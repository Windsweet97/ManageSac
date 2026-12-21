import { publicNotice, validateNotice } from './announcements';
import type { NoticeFeed } from 'shared';
import { feedKinds, project } from './integrations';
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
  Request,
} from '@nestjs/common';
import { CampusRecord, Prisma } from '@prisma/client';
import { RoleCode } from 'shared';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import {
  resolveHomeroomTeacherStudentIds,
  resolveHomeroomCoordinatorStudentIds,
} from '../common/utils/homeroom-scope';
import { schoolTimeZone } from '../common/utils/school-date';
import { PrismaService } from '../prisma/prisma.service';
import { catalog } from './catalog';

type Actor = AuthenticatedRequest['user'];
type DB = Prisma.TransactionClient;
type Fields = Record<string, string>;
function now() {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: schoolTimeZone(),
    dateStyle: 'short',
    timeStyle: 'short',
  })
    .format(new Date())
    .replace(' ', 'T');
}
function validate(fields: Fields, input: Fields) {
  const data: Fields = {};
  for (const [key, type] of Object.entries(fields)) {
    const v = typeof input?.[key] === 'string' ? input[key].trim() : '';
    let valid = !!v && v.length <= (type === 'textarea' ? 2000 : 150);
    if (type.includes('|')) valid = valid && type.split('|').includes(v);
    if (type === 'number') valid = /^[1-9]\d{0,2}$/.test(v);
    if (type === 'amount') valid = /^\d{1,8}(\.\d{1,2})?$/.test(v) && Number(v) > 0;
    if (type.startsWith('date')) {
      const date = new Date((type === 'date' ? v + 'T00:00' : v) + ':00Z');
      valid =
        Number.isFinite(+date) && date.toISOString().slice(0, type === 'date' ? 10 : 16) === v;
    }
    if (!valid) throw new BadRequestException('請檢查' + key);
    data[key] = v;
  }
  if ((data.截止 || data.取餐) && (data.截止 || data.取餐) <= now())
    throw new BadRequestException('請選擇未來時間');
  if (data.開始 && data.開始 >= data.結束) throw new BadRequestException('結束時間須晚於開始');
  return data;
}
function visible(kind: string, role: string) {
  if (!Object.prototype.hasOwnProperty.call(catalog, kind)) return false;
  if (role === 'SecurityGuard') return kind === 'leave';
  if (role === 'DormManager') return kind === 'notice';
  return catalog[kind].readers?.includes(role) ?? true;
}
function actions(r: CampusRecord, u: Actor) {
  const data = r.data as Fields;
  const choices = Object.entries(catalog[r.kind].steps?.[r.state] ?? {})
    .filter(([, roles]) => roles.includes(u.role))
    .map(([s]) => s);
  if (r.kind === 'leave') {
    if (
      ['Student', 'Parent'].includes(u.role) &&
      (r.state.startsWith('待') || (r.state === '已批准' && now() < data.結束))
    )
      choices.push('已撤回');
    if (r.state === '已批准' && (now() < data.開始 || now() >= data.結束))
      return choices.filter((x) => x !== '已離校');
    if (r.state.startsWith('待') && now() >= data.結束)
      return choices.filter((x) => ['已拒絕', '已撤回'].includes(x));
  }
  return r.kind === 'ledger' && data.類別 === '充值' ? [] : choices;
}
async function roster(db: DB, u: Actor) {
  let ids: string[] = [];
  switch (u.role) {
    case 'Student':
      ids = [u.id];
      break;
    case 'Parent':
      ids = (await db.parentStudent.findMany({ where: { parentId: u.id } })).map(
        (x) => x.studentId,
      );
      break;
    case 'Teacher':
      ids = await resolveHomeroomTeacherStudentIds(db, u.id);
      break;
    case 'Coordinator':
      ids = await resolveHomeroomCoordinatorStudentIds(db, u.id);
      break;
    case 'SecurityGuard':
      ids = (
        await db.campusRecord.findMany({
          where: { kind: 'leave', state: { in: ['已批准', '已離校'] } },
        })
      ).map((x) => x.studentId!);
      break;
  }
  return db.user.findMany({
    where: {
      ...(['Admin', 'Principal'].includes(u.role) ? {} : { id: { in: ids } }),
      status: 'ACTIVE',
      deletedAt: null,
      roles: { some: { role: { code: 'STUDENT' } } },
    },
    select: { id: true, fullName: true, studentProfile: { select: { studentNumber: true } } },
    orderBy: { fullName: 'asc' },
  });
}
function event(u: Actor, state: string, note = '') {
  return { actor: u.id, role: u.role, state, note, at: new Date().toISOString() };
}
async function audit(db: DB, u: Actor, r: CampusRecord) {
  await db.auditLog.create({
    data: {
      actorId: u.id,
      targetId: r.id,
      targetType: 'CampusRecord',
      event: 'campus.' + r.kind,
      metadata: { state: r.state, revision: r.revision },
    },
  });
}
@Controller('campus')
@Roles(...Object.values(RoleCode))
export class CampusController {
  constructor(@Inject(PrismaService) private db: PrismaService) {}
  @Get('announcements')
  async announcements(): Promise<NoticeFeed> {
    const time = now();
    const rows = await this.db.campusRecord.findMany({
      where: {
        kind: 'notice',
        state: '已發布',
        studentId: null,
        AND: [{ data: { path: ['開始'], lte: time } }, { data: { path: ['結束'], gt: time } }],
        OR: ['全校', '週報'].map((channel) => ({ data: { path: ['渠道'], equals: channel } })),
      },
      select: { id: true, data: true },
      orderBy: { createdAt: 'desc' },
    });
    return {
      version: 1,
      timeZone: schoolTimeZone(),
      items: rows
        .map((row) => publicNotice(row.id, row.data as Fields))
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt)),
    };
  }
  @Get('exchange/:provider')
  @Roles(RoleCode.Admin)
  async exchange(@Param('provider') provider: string) {
    const kinds = feedKinds(provider);
    const rows = await this.db.campusRecord.findMany({
      where: { kind: { in: kinds } },
      orderBy: { updatedAt: 'asc' },
    });
    const time = now();
    return {
      version: 1,
      provider,
      zone: schoolTimeZone(),
      items: rows.flatMap((r) => project(provider, r, time)),
    };
  }
  @Get()
  async list(@Request() { user: u }: AuthenticatedRequest) {
    const students = await roster(this.db, u);
    const modules = Object.entries(catalog)
      .filter(([k]) => visible(k, u.role))
      .map(([kind, s]) => ({
        kind,
        name: s.name,
        fields: s.fields,
        global: !!s.global,
        write: s.writers.includes(u.role),
      }));
    const gate = u.role === 'SecurityGuard';
    const records = await this.db.campusRecord.findMany({
      where: {
        OR: modules.map((m) => ({
          kind: m.kind,
          studentId: m.global ? null : { in: students.map((x) => x.id) },
        })),
        ...(gate ? { state: { in: ['已批准', '已離校'] } } : {}),
      },
      orderBy: { updatedAt: 'desc' },
    });
    const time = now();
    const rows = records.flatMap((r) => {
      const d = r.data as Fields;
      if (
        r.kind === 'notice' &&
        !catalog.notice.writers.includes(u.role) &&
        (r.state !== '已發布' || time < d.開始 || time >= d.結束)
      )
        return [];
      const allowed = actions(r, u);
      if (gate && !allowed.length) return [];
      return [
        {
          id: r.id,
          kind: r.kind,
          state: r.state,
          revision: r.revision,
          studentId: r.studentId,
          actions: allowed,
          data: gate ? { 開始: d.開始, 結束: d.結束 } : d,
          history: gate
            ? []
            : (r.history as Fields[]).map(({ role, state, note, at }) => ({
                role,
                state,
                note,
                at,
              })),
        },
      ];
    });
    return {
      modules,
      students: gate ? students.filter((s) => rows.some((r) => r.studentId === s.id)) : students,
      rows,
      zone: schoolTimeZone(),
    };
  }
  @Post('import/:source/:kind')
  @Roles(RoleCode.Admin)
  importRecord(
    @Param('source') source: string,
    @Param('kind') kind: string,
    @Request() req: AuthenticatedRequest,
    @Body() body: { studentId: string; data: Fields },
  ) {
    if (['feishu', 'lark'].includes(source) && kind === 'weekly') {
      return this.create('notice', req, { studentId: '', data: { ...body?.data, 渠道: '週報' } });
    }
    if (source === 'managebac' && ['schedule', 'homework', 'attendance'].includes(kind))
      return this.create(kind, req, body);
    if (source === 'face-terminal' && kind === 'attendance') {
      if (body?.data?.出勤 !== '出席') throw new BadRequestException('只接受已核實的出席事件');
      return this.create(kind, req, body);
    }
    throw new BadRequestException('不支援此來源或資料類別');
  }
  @Post(':kind')
  create(
    @Param('kind') kind: string,
    @Request() { user: u }: AuthenticatedRequest,
    @Body() body: { studentId: string; data: Fields },
  ) {
    if (!visible(kind, u.role) || !catalog[kind].writers.includes(u.role))
      throw new ForbiddenException();
    const spec = catalog[kind],
      data = validate(spec.fields, body?.data);
    if (kind === 'notice') validateNotice(data, body.data, now());
    return this.db.$transaction(async (db) => {
      const studentId = spec.global ? null : body?.studentId;
      if (!spec.global && !(await roster(db, u)).some((x) => x.id === studentId))
        throw new ForbiddenException();
      let state = spec.initial;
      if (kind === 'notice' && data.渠道 === '週報') {
        const url = data.週報連結;
        await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${url}))`;
        const duplicate = await db.campusRecord.findFirst({
          where: { kind, state, data: { path: ['週報連結'], equals: url } },
        });
        if (duplicate) return { id: duplicate.id, state, duplicate: true };
      }
      if (kind === 'ledger' || kind === 'attendance') {
        await db.$queryRaw`SELECT id FROM users WHERE id=${studentId} FOR UPDATE`;
        const entries = await db.campusRecord.findMany({ where: { kind, studentId } });
        if (kind === 'ledger') {
          if (entries.some((x) => (x.data as Fields).交易編號 === data.交易編號))
            throw new ConflictException('交易編號重複');
          const balance = entries
            .filter((x) => x.state === '已記帳')
            .reduce((total, x) => {
              const line = x.data as Fields;
              return total + (line.類別 === '充值' ? 1 : -1) * Math.round(Number(line.金額) * 100);
            }, 0);
          if (data.類別 !== '充值' && balance < Math.round(Number(data.金額) * 100))
            throw new ConflictException('餘額不足');
        } else if (
          entries.some((x) => {
            const d = x.data as Fields;
            return (
              x.state !== '已作廢' &&
              d.日期 === data.日期 &&
              d.類別 === data.類別 &&
              d.課程或時段 === data.課程或時段
            );
          })
        )
          throw new ConflictException('已有考勤紀錄，請先作廢再更正');
      }
      if (kind === 'leave' || kind === 'schedule') {
        if (data.結束 <= now()) throw new BadRequestException('時段已結束');
        if (kind === 'leave') {
          if (u.role === 'Parent') state = '待班主任審批';
          else if (
            !(await db.parentStudent.findFirst({
              where: {
                studentId: studentId!,
                parent: {
                  deletedAt: null,
                  status: 'ACTIVE',
                  roles: { some: { role: { code: 'PARENT' } } },
                },
              },
            }))
          )
            throw new BadRequestException('請先聯絡校方綁定家長');
        }
        await db.$queryRaw`SELECT id FROM users WHERE id=${studentId} FOR UPDATE`;
        const active = await db.campusRecord.findMany({
          where: { kind, studentId, state: { notIn: ['已拒絕', '已撤回', '已返校', '已取消'] } },
        });
        if (
          active.some((x) => {
            const d = x.data as Fields;
            return d.開始 < data.結束 && data.開始 < d.結束;
          })
        )
          throw new ConflictException('已有重疊時段');
      }
      const r = await db.campusRecord.create({
        data: { kind, studentId, authorId: u.id, state, data, history: [event(u, state)] },
      });
      await audit(db, u, r);
      return { id: r.id, state };
    });
  }
  @Post(':kind/:id')
  change(
    @Param('kind') kind: string,
    @Param('id') id: string,
    @Request() { user: u }: AuthenticatedRequest,
    @Body() body: { revision: number; state: string; note?: string },
  ) {
    if (!visible(kind, u.role)) throw new ForbiddenException();
    const note = typeof body?.note === 'string' ? body.note.trim() : '';
    return this.db.$transaction(async (db) => {
      const r = await db.campusRecord.findFirst({ where: { id, kind } });
      if (!r || (!catalog[kind].global && !(await roster(db, u)).some((x) => x.id === r.studentId)))
        throw new ForbiddenException();
      if (r.revision !== body?.revision) throw new ConflictException('狀態已更新，請重新整理');
      if (kind === 'ledger' && (r.data as Fields).類別 === '充值')
        throw new BadRequestException('充值紀錄不可作廢');
      if (!actions(r, u).includes(body.state)) throw new ForbiddenException();
      if (
        note.length > 2000 ||
        (!note && ['已拒絕', '已提交', '已批閱', '討論中', '待核帳', '待提交'].includes(body.state))
      )
        throw new BadRequestException('請填寫內容（最多 2000 字）');
      const result = await db.campusRecord.updateMany({
        where: { id, revision: r.revision },
        data: {
          state: body.state,
          revision: { increment: 1 },
          history: [...(r.history as Fields[]), event(u, body.state, note)],
        },
      });
      if (!result.count) throw new ConflictException('請重新整理');
      await audit(db, u, { ...r, state: body.state, revision: r.revision + 1 });
      return { id, state: body.state };
    });
  }
}
