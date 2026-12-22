import { BadRequestException } from '@nestjs/common';
import type { Prisma, CampusRecord } from '@prisma/client';
import { schoolDate, schoolTime, type Roll, type RollRow, type CalendarEntry } from 'shared';
import type { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import { schoolTimeZone } from '../common/utils/school-date';
import { roster } from '../campus/roster';
import { saieCalendar } from '../campus/school-calendar';
export type Actor = AuthenticatedRequest['user'];
export type DB = Prisma.TransactionClient;
export type Fields = Record<string, string>;
export const labels = {
  present: '出席',
  late: '遲到',
  absent: '缺席',
  early: '早退',
  clear: '未點名',
};
const times = [
  '08:20-09:05',
  '09:15-10:00',
  '10:20-11:05',
  '11:15-12:00',
  '13:30-14:15',
  '14:25-15:10',
  '15:30-16:15',
  '16:25-17:10',
];
export function localTime(at: Date, zone: string) {
  return schoolDate(at, zone) + 'T' + schoolTime(at, zone);
}
export function closedDay(date: string, events: CalendarEntry[], builtIn: boolean) {
  if (events.some((e) => e.type === 'holiday')) return true;
  if (events.some((e) => ['teaching', 'conference'].includes(e.type))) return false;
  const weekend = [0, 6].includes(new Date(date).getUTCDay());
  return weekend || (builtIn && (date < '2026-08-17' || date > '2027-06-13'));
}
export function leaveCoverage(
  start: string,
  end: string,
  intervals: { from: string; to: string }[],
): RollRow['coverage'] {
  let through = start;
  let partial = false;
  for (const { from, to } of [...intervals].sort((a, b) => a.from.localeCompare(b.from))) {
    if (from >= to || from >= end || to <= start) continue;
    partial = true;
    if (from <= through && to > through) through = to;
  }
  return through >= end ? 'full' : partial ? 'partial' : 'none';
}
export function checkDate(date: string) {
  if (
    typeof date !== 'string' ||
    !/^\d{4}-\d\d-\d\d$/.test(date) ||
    !Number.isFinite(Date.parse(date)) ||
    new Date(date).toISOString().slice(0, 10) !== date ||
    date < '2026-08-01' ||
    date > '2027-06-30'
  )
    throw new BadRequestException('請選擇本學年日期');
}
export async function readRoll(
  db: DB,
  u: Actor,
  requested?: string,
  subset?: string[],
): Promise<Roll> {
  const zone = schoolTimeZone();
  const now = localTime(new Date(), zone);
  const today = now.slice(0, 10);
  const date =
    requested ??
    (today < '2026-08-01' ? '2026-08-01' : today > '2027-06-30' ? '2027-06-30' : today);
  checkDate(date);
  const people = (await roster(db, u)).filter((p) => !subset || subset.includes(p.id));
  const ids = people.map((p) => p.id);
  const [school, enrolments, records] = await Promise.all([
    db.campusRecord.findUnique({ where: { id: 'managebac-calendar-2026-27' } }),
    db.homeroomStudentEnrollment.findMany({
      where: { studentId: { in: ids }, activeKey: { not: null } },
      select: { studentId: true, homeroomClass: { select: { id: true, name: true } } },
    }),
    db.campusRecord.findMany({
      where: {
        studentId: { in: ids },
        OR: [
          { kind: 'attendance', data: { path: ['日期'], equals: date } },
          {
            kind: 'schedule',
            state: '已排定',
            data: { path: ['開始'], string_starts_with: date + 'T' },
          },
          {
            kind: 'leave',
            state: { in: ['已批准', '已離校', '已返校'] },
            AND: [
              { data: { path: ['開始'], lt: date + 'T24:00' } },
              { data: { path: ['結束'], gt: date + 'T00:00' } },
            ],
          },
        ],
      },
    }),
  ]);
  const calendar = (school ? (school.data as CalendarEntry[]) : saieCalendar).filter(
    (e) => e.start <= date && date <= e.end,
  );
  const closed = closedDay(date, calendar, !school);
  const classes = new Map(enrolments.map((e) => [e.studentId, e.homeroomClass]));
  const byStudent = new Map<string, CampusRecord[]>();
  for (const record of records) {
    const list = byStudent.get(record.studentId!) ?? [];
    list.push(record);
    byStudent.set(record.studentId!, list);
  }
  const rows: RollRow[] = [];
  for (const person of people) {
    const group = classes.get(person.id);
    const items = byStudent.get(person.id) ?? [];
    const leaves = items
      .filter((r) => r.kind === 'leave')
      .map((r) => {
        const d = r.data as Fields;
        const returned = r.state === '已返校' ? localTime(r.updatedAt, zone) : d.結束;
        return { from: d.開始, to: returned < d.結束 ? returned : d.結束 };
      });
    const lessons = items.filter((r) => r.kind === 'schedule').map((r) => r.data as Fields);
    const slots = [
      { slot: 'arrival', start: '08:00', end: '08:01', course: '', template: false },
      ...(lessons.length
        ? lessons.map((d) => ({
            slot: d.開始.slice(11),
            start: d.開始.slice(11),
            end: d.結束.startsWith(date) ? d.結束.slice(11) : '24:00',
            course: d.課程或活動,
            template: false,
          }))
        : times.map((time, i) => ({
            slot: time.slice(0, 5),
            start: time.slice(0, 5),
            end: time.slice(6),
            course: 'P' + (i + 1),
            template: true,
          }))),
    ];
    const attendance = items.filter((r) => r.kind === 'attendance');
    // Preserve saved sessions even if the timetable is later replaced.
    for (const r of attendance) {
      const d = r.data as Fields;
      if (d.slot && !slots.some((s) => s.slot === d.slot))
        slots.push({
          slot: d.slot,
          start: d.start,
          end: d.end,
          course: d.課程或時段,
          template: false,
        });
    }
    for (const slot of slots) {
      const from = date + 'T' + slot.start,
        to = date + 'T' + slot.end;
      const coverage = leaveCoverage(from, to, leaves);
      const r = attendance.find((r) => (r.data as Fields).slot === slot.slot);
      const d = r?.data as Fields | undefined;
      const saved = r?.state === '已登記';
      const status = saved
        ? (d!.mark as RollRow['status'])
        : closed
          ? 'closed'
          : coverage === 'full'
            ? 'leave'
            : 'pending';
      const version = [
        r?.id ?? '-',
        r?.revision ?? 0,
        coverage,
        closed,
        slot.end,
        slot.course,
      ].join('|');
      rows.push({
        ...slot,
        studentId: person.id,
        name: person.fullName,
        number: person.studentProfile?.studentNumber ?? '',
        classId: group?.id ?? '-',
        className: group?.name ?? '',
        coverage,
        status,
        saved,
        version,
        source: d?.source ?? '',
        at: d?.at ?? '',
        history: ((r?.history ?? []) as Fields[]).map((h) => ({
          at: h.at,
          mark: h.mark,
          note: h.note,
          source: h.source,
        })),
      });
    }
  }
  return {
    date,
    today,
    now,
    zone,
    closed,
    calendar,
    rows,
    editable: ['Teacher', 'Admin'].includes(u.role),
  };
}
