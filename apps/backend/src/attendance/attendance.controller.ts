import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Inject,
  Param,
  Post,
  Query,
  Request,
} from '@nestjs/common';
import { marks, RoleCode, type Mark, type RollChange } from 'shared';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import { PrismaService } from '../prisma/prisma.service';
import { checkDate, labels, readRoll, type Actor, type Fields } from './roll';

type Source = 'manual' | 'face-terminal' | 'managebac';
interface ImportEvent {
  eventId: string;
  studentId: string;
  date: string;
  slot: string;
  mark: Mark;
  observedAt?: string;
}
const readers = [
  RoleCode.Admin,
  RoleCode.Teacher,
  RoleCode.Principal,
  RoleCode.Coordinator,
  RoleCode.Parent,
  RoleCode.Student,
];
@Controller('attendance')
export class AttendanceController {
  constructor(@Inject(PrismaService) private db: PrismaService) {}
  @Get()
  @Roles(...readers)
  read(@Request() req: AuthenticatedRequest, @Query('date') date?: string) {
    return readRoll(this.db, req.user, date);
  }
  @Post('batch')
  @Roles(RoleCode.Admin, RoleCode.Teacher)
  save(
    @Request() req: AuthenticatedRequest,
    @Body() body: { date: string; changes: RollChange[] },
  ) {
    return saveRoll(this.db, req.user, body?.date, body?.changes, 'manual');
  }
  @Post('import/:source')
  @Roles(RoleCode.Admin)
  ingest(
    @Request() req: AuthenticatedRequest,
    @Param('source') source: string,
    @Body() body: ImportEvent,
  ) {
    return importEvent(this.db, req.user, source, body);
  }
}

export function importEvent(db: PrismaService, user: Actor, source: string, body: ImportEvent) {
  if (user.role !== RoleCode.Admin) throw new ForbiddenException();
  if (
    !['managebac', 'face-terminal'].includes(source) ||
    typeof body?.eventId !== 'string' ||
    !/^[\w.-]{1,100}$/.test(body.eventId)
  )
    throw new BadRequestException('無效事件');
  const { date, slot, studentId, eventId, observedAt } = body;
  checkDate(date);
  let mark = body.mark;
  if (source === 'face-terminal') {
    if (typeof observedAt !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(observedAt))
      throw new BadRequestException('無效事件');
    mark = observedAt > (slot === 'arrival' ? '08:00' : slot) ? 'late' : 'present';
  }
  if (!marks.includes(mark)) throw new BadRequestException('無效事件');
  return saveRoll(
    db,
    user,
    date,
    [{ studentId, slot, mark, version: '' }],
    source as Source,
    eventId,
    source === 'face-terminal' ? observedAt : undefined,
  );
}

async function saveRoll(
  db: PrismaService,
  user: Actor,
  date: string,
  changes: RollChange[],
  source: Source,
  eventId?: string,
  observedAt?: string,
) {
  checkDate(date);
  if (!Array.isArray(changes) || changes.length < 1 || changes.length > 300)
    throw new BadRequestException('無效考勤');
  const keys = new Set<string>();
  for (const c of changes) {
    if (
      typeof c?.studentId !== 'string' ||
      typeof c.slot !== 'string' ||
      (!marks.includes(c.mark as Mark) && c.mark !== 'clear') ||
      typeof c.version !== 'string' ||
      (c.note !== undefined && (typeof c.note !== 'string' || c.note.length > 300))
    )
      throw new BadRequestException('無效考勤');
    const key = c.studentId + '|' + c.slot;
    if (keys.has(key)) throw new BadRequestException('重複考勤');
    keys.add(key);
  }
  const ids = [...new Set(changes.map((c) => c.studentId))].sort();
  return db.$transaction(
    async (tx) => {
      const receipt = eventId ? 'attendance:' + source + ':' + eventId : '';
      const fingerprint = JSON.stringify([
        date,
        changes[0].studentId,
        changes[0].slot,
        changes[0].mark,
        observedAt,
      ]);
      if (receipt) {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${receipt}))`;
        const prior = await tx.campusRecord.findUnique({ where: { id: receipt } });
        if (prior) {
          if ((prior.data as Fields).fingerprint !== fingerprint)
            throw new ConflictException('事件編號衝突');
          return { count: 0, duplicate: true };
        }
      }
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'roll:' + date}))`;
      const roll = await readRoll(tx, user, date, ids);
      for (const c of changes) {
        const row = roll.rows.find((r) => r.studentId === c.studentId && r.slot === c.slot);
        if (!row) throw new ForbiddenException('無權操作此學生或節次');
        if (source === 'manual' && row.version !== c.version)
          throw new ConflictException('狀態已更新，請重新整理');
        if (
          date > roll.today ||
          (date === roll.today && (observedAt ?? row.start) > roll.now.slice(11))
        )
          throw new BadRequestException('尚未到點名時間');
        if (observedAt && c.slot !== 'arrival' && (observedAt < row.start || observedAt >= row.end))
          throw new BadRequestException('不在課堂時段');
        const note = c.note?.trim() ?? '';
        if (source !== 'manual' && (row.saved || roll.closed || row.coverage !== 'none'))
          throw new ConflictException('需要人工核對');
        if (c.mark === 'clear' && !row.saved) throw new BadRequestException('無效考勤');
        if ((row.saved || roll.closed || row.coverage !== 'none') && !note)
          throw new BadRequestException('請填寫核對或更正原因');
        const id = 'roll:' + date + ':' + c.studentId + ':' + c.slot;
        const state = c.mark === 'clear' ? '已作廢' : '已登記';
        const at = new Date().toISOString();
        const data = {
          日期: date,
          類別: c.slot === 'arrival' ? '到校' : '課堂',
          課程或時段: row.course || '到校',
          出勤: labels[c.mark],
          slot: c.slot,
          start: row.start,
          end: row.end,
          mark: c.mark,
          source,
          at,
          observedAt: observedAt ?? '',
        };
        const entry = {
          actor: user.id,
          role: user.role,
          at,
          state,
          source,
          note,
          mark: c.mark,
          eventId: eventId ?? '',
        };
        const prior = await tx.campusRecord.findUnique({ where: { id } });
        const history = [...((prior?.history ?? []) as Fields[]), entry];
        const r = await tx.campusRecord.upsert({
          where: { id },
          create: {
            id,
            kind: 'attendance',
            authorId: user.id,
            studentId: c.studentId,
            state,
            data,
            history,
          },
          update: { data, state, history, revision: { increment: 1 } },
        });
        await tx.auditLog.create({
          data: {
            actorId: user.id,
            targetType: 'CampusRecord',
            targetId: id,
            event: 'attendance.' + source,
            metadata: {
              mark: c.mark,
              revision: r.revision,
              coverage: row.coverage,
              closed: roll.closed,
            },
          },
        });
      }
      if (receipt)
        await tx.campusRecord.create({
          data: {
            id: receipt,
            kind: 'attendanceReceipt',
            authorId: user.id,
            state: 'done',
            data: { fingerprint },
            history: [],
          },
        });
      return { count: changes.length, duplicate: false };
    },
    { timeout: 20000 },
  );
}
