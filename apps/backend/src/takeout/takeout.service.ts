import { createHash } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Prisma, TakeoutMeal, TakeoutPermission, TakeoutPickup } from '@prisma/client';
import { databaseRoles, RoleCode } from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  resolveHomeroomCoordinatorStudentIds,
  resolveHomeroomTeacherStudentIds,
} from '../common/utils/homeroom-scope';
import { schoolDateKey, schoolTimeZone } from '../common/utils/school-date';
import {
  ConfirmTakeoutPickupDto,
  CreateTakeoutPermissionDto,
  TakeoutPermissionQueryDto,
} from './dto/takeout.dto';
import { normalizeTakeoutRule, parseTakeoutDate, takeoutRuleMatches } from './takeout.rules';

export const TAKEOUT_READ_ROLES = [
  RoleCode.Admin,
  RoleCode.Principal,
  RoleCode.Coordinator,
  RoleCode.Teacher,
];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_STUDENT: Prisma.UserWhereInput = {
  deletedAt: null,
  status: 'ACTIVE',
  roles: { some: { role: { code: 'STUDENT' } } },
};
const STUDENT_SELECT = {
  id: true,
  fullName: true,
  preferredName: true,
  aliasName: true,
  homeroomStudentEnrollments: {
    where: {
      activeKey: { not: null },
      homeroomClass: { is: { classType: 'HOMEROOM' as const, deletedAt: null, archivedAt: null } },
    },
    select: { homeroomClass: { select: { name: true } } },
  },
} satisfies Prisma.UserSelect;
type Student = Prisma.UserGetPayload<{ select: typeof STUDENT_SELECT }>;
const PICKUP_INCLUDE = {
  student: { select: STUDENT_SELECT },
  confirmedBy: { select: { fullName: true } },
} satisfies Prisma.TakeoutPickupInclude;
type Pickup = Prisma.TakeoutPickupGetPayload<{ include: typeof PICKUP_INCLUDE }>;
type Client = PrismaService | Prisma.TransactionClient;

@Injectable()
export class TakeoutService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** 在幂等缓存命中前复验当前对象范围，转班后旧操作者不能重放。 */
  async authorizeWrite(
    action: string,
    body: CreateTakeoutPermissionDto,
    id: string,
    actorId: string,
    role: RoleCode,
    key: string,
  ) {
    this.key(key);
    const permission = action === 'createPermissions' || action === 'revokePermission';
    if (permission) await this.homeroomWriter(this.prisma, actorId, role);
    else await this.actor(this.prisma, actorId, role, [RoleCode.SecurityGuard]);
    if (action === 'createPermissions') {
      const ids = await resolveHomeroomTeacherStudentIds(this.prisma, actorId);
      if (
        !Array.isArray(body?.studentIds) ||
        body.studentIds.some((studentId) => !ids.includes(studentId))
      )
        throw new ForbiddenException('权限不足');
    }
    if (action === 'revokePermission') await this.managedPermission(this.prisma, id, actorId);
    // 日期约束在命令内执行；缓存重放跨午夜仍返回首次结果，不再次写入。
  }

  async academicYears() {
    return this.prisma.academicYear.findMany({
      where: { isActive: true, status: 'ACTIVE' },
      select: { id: true, isActive: true, status: true, startDate: true, endDate: true },
    });
  }

  async students(actorId: string, role: RoleCode) {
    await this.actor(this.prisma, actorId, role, TAKEOUT_READ_ROLES);
    const ids = await this.scope(this.prisma, actorId, role);
    const manageable = new Set(await this.writableStudentIds(this.prisma, actorId));
    const students = await this.prisma.user.findMany({
      where: { ...VALID_STUDENT, ...(ids === null ? {} : { id: { in: ids } }) },
      select: {
        ...STUDENT_SELECT,
        takeoutPermissionsAsStudent: {
          where: { status: 'ACTIVE' },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { fullName: 'asc' },
    });
    return students.map((student) => ({
      ...this.studentProjection(student),
      manageable: manageable.has(student.id),
      permissions: student.takeoutPermissionsAsStudent.map((rule) =>
        this.permissionProjection(rule),
      ),
    }));
  }

  async permissions(query: TakeoutPermissionQueryDto, actorId: string, role: RoleCode) {
    await this.actor(this.prisma, actorId, role, TAKEOUT_READ_ROLES);
    const ids = await this.scope(this.prisma, actorId, role);
    if (query.studentId && ids !== null && !ids.includes(query.studentId))
      throw new ForbiddenException('权限不足');
    const rows = await this.prisma.takeoutPermission.findMany({
      where: {
        ...(query.studentId
          ? { studentId: query.studentId }
          : ids === null
            ? {}
            : { studentId: { in: ids } }),
        ...(query.status ? { status: query.status } : {}),
        student: { is: VALID_STUDENT },
      },
      include: {
        createdBy: { select: { fullName: true } },
        revokedBy: { select: { fullName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((row) => ({
      ...this.permissionProjection(row),
      createdByName: row.createdBy.fullName,
      revokedByName: row.revokedBy?.fullName ?? null,
    }));
  }

  async createPermissions(
    dto: CreateTakeoutPermissionDto,
    actorId: string,
    role: RoleCode,
    key: string,
    requestId = key,
  ) {
    this.key(key);
    return this.command(
      actorId,
      key,
      'create',
      dto,
      async (tx) => {
        await this.homeroomWriter(tx, actorId, role);
        const ids = await resolveHomeroomTeacherStudentIds(tx, actorId);
        if (dto.studentIds.some((id) => !ids.includes(id)))
          throw new ForbiddenException('权限不足');
      },
      async (tx) => {
        const { rule, enrollments } = await this.creationContext(tx, dto, actorId);
        const result = [];
        for (const studentId of dto.studentIds) {
          const row = await tx.takeoutPermission.create({
            data: {
              ...rule,
              studentId,
              homeroomClassId: enrollments.find((item) => item.studentId === studentId)!
                .homeroomClassId,
              createdById: actorId,
            },
          });
          await this.audit(tx, 'TAKEOUT_PERMISSION_CREATED', actorId, row, requestId);
          result.push(row.id);
        }
        return result;
      },
    );
  }

  async revokePermission(
    id: string,
    actorId: string,
    role: RoleCode,
    key: string,
    requestId = key,
  ) {
    this.key(key);
    return this.command(
      actorId,
      key,
      'revoke',
      { id },
      async (tx) => {
        await this.homeroomWriter(tx, actorId, role);
        await this.managedPermission(tx, id, actorId);
      },
      async (tx) => {
        const row = await this.managedPermission(tx, id, actorId);
        if (row.status === 'REVOKED') return [row.id];
        const changed = await tx.takeoutPermission.updateMany({
          where: { id, status: 'ACTIVE' },
          data: { status: 'REVOKED', revokedById: actorId, revokedAt: new Date() },
        });
        if (changed.count)
          await this.audit(tx, 'TAKEOUT_PERMISSION_REVOKED', actorId, row, requestId);
        return [row.id];
      },
    );
  }

  async today(meal: TakeoutMeal, actorId: string, role: RoleCode) {
    this.meal(meal);
    await this.actor(this.prisma, actorId, role, [...TAKEOUT_READ_ROLES, RoleCode.SecurityGuard]);
    const dateKey = schoolDateKey();
    const date = parseTakeoutDate(dateKey);
    const ids =
      role === RoleCode.SecurityGuard ? null : await this.scope(this.prisma, actorId, role);
    const scope = ids === null ? {} : { studentId: { in: ids } };
    const [rules, pickups] = await Promise.all([
      this.prisma.takeoutPermission.findMany({
        where: {
          ...scope,
          status: 'ACTIVE',
          startDate: { lte: date },
          endDate: { gte: date },
          meals: { has: meal },
          student: { is: VALID_STUDENT },
        },
        include: { student: { select: STUDENT_SELECT } },
      }),
      this.prisma.takeoutPickup.findMany({
        where: {
          ...scope,
          pickupDate: date,
          meal,
          status: 'CONFIRMED',
          student: { is: VALID_STUDENT },
        },
        include: PICKUP_INCLUDE,
        orderBy: { confirmedAt: 'desc' },
      }),
    ]);
    const confirmedIds = new Set(pickups.map((row) => row.studentId));
    const allowed = new Map<string, Student>();
    for (const rule of rules)
      if (takeoutRuleMatches(rule, date, meal)) allowed.set(rule.studentId, rule.student);
    return {
      date: dateKey,
      timeZone: schoolTimeZone(),
      meal,
      pending: [...allowed.values()]
        .filter((student) => !confirmedIds.has(student.id))
        .map((student) => ({
          ...this.studentProjection(student),
          meal,
          status: 'PENDING',
          confirmedAt: null,
          confirmedByName: null,
        })),
      confirmed: pickups.map((row) => this.pickupProjection(row)),
    };
  }

  async confirmPickup(
    dto: ConfirmTakeoutPickupDto,
    actorId: string,
    role: RoleCode,
    key: string,
    requestId = key,
  ) {
    this.key(key);
    this.meal(dto.meal);
    return this.command(
      actorId,
      key,
      'confirm',
      dto,
      (tx) => this.actor(tx, actorId, role, [RoleCode.SecurityGuard]),
      async (tx) => {
        const dateKey = schoolDateKey();
        const date = parseTakeoutDate(dateKey);
        const rule = await this.matchingPermission(tx, dto.studentId, dto.meal, date);
        const activeKey = `${dto.studentId}:${dateKey}:${dto.meal}`;
        const existing = await tx.takeoutPickup.findUnique({
          where: { activeKey },
          select: { id: true },
        });
        if (existing) return [existing.id];
        const row = await tx.takeoutPickup.create({
          data: {
            studentId: dto.studentId,
            meal: dto.meal,
            pickupDate: date,
            permissionId: rule.id,
            activeKey,
            confirmedById: actorId,
          },
        });
        await this.audit(tx, 'TAKEOUT_PICKUP_CONFIRMED', actorId, row, requestId);
        return [row.id];
      },
    );
  }

  async voidPickup(id: string, actorId: string, role: RoleCode, key: string, requestId = key) {
    this.key(key);
    return this.command(
      actorId,
      key,
      'void',
      { id },
      async (tx) => {
        await this.actor(tx, actorId, role, [RoleCode.SecurityGuard]);
        await this.currentPickup(tx, id);
      },
      async (tx) => {
        const row = await this.currentPickup(tx, id);
        if (row.status === 'VOIDED') return [row.id];
        const changed = await tx.takeoutPickup.updateMany({
          where: { id, pickupDate: parseTakeoutDate(schoolDateKey()), status: 'CONFIRMED' },
          data: { status: 'VOIDED', activeKey: null, voidedById: actorId, voidedAt: new Date() },
        });
        if (changed.count) await this.audit(tx, 'TAKEOUT_PICKUP_VOIDED', actorId, row, requestId);
        const result = (await tx.takeoutPickup.findUnique({
          where: { id },
          select: { id: true, status: true },
        }))!;
        // 校验与条件更新之间跨午夜时，不返回未撤销的旧日记录冒充成功。
        if (result.status !== 'VOIDED') throw new ForbiddenException('权限不足');
        return [result.id];
      },
    );
  }

  private async actor(client: Client, actorId: string, role: RoleCode, allowed: RoleCode[]) {
    if (!allowed.includes(role)) throw new ForbiddenException('权限不足');
    const row = await client.user.findFirst({
      where: { id: actorId, deletedAt: null, status: 'ACTIVE' },
      select: { roles: { select: { role: { select: { code: true } } } } },
    });
    const codes = row?.roles.map((item) => item.role.code) ?? [];
    const code = databaseRoles[role];
    if (
      !codes.some((item) => item === code) ||
      (codes.includes('SECURITY_GUARD') && codes.length !== 1)
    )
      throw new ForbiddenException('权限不足');
  }

  /** 兼任班主任也只能管理自己当前负责的学生。 */
  private async homeroomWriter(client: Client, actorId: string, role: RoleCode) {
    if (!TAKEOUT_READ_ROLES.includes(role)) throw new ForbiddenException('权限不足');
    const row = await client.user.findFirst({
      where: { id: actorId, deletedAt: null, status: 'ACTIVE' },
      select: { roles: { select: { role: { select: { code: true } } } } },
    });
    const codes = row?.roles.map((item) => item.role.code) ?? [];
    const sessionCode = databaseRoles[role];
    if (
      !codes.includes('TEACHER') ||
      !codes.some((item) => item === sessionCode) ||
      codes.includes('SECURITY_GUARD')
    )
      throw new ForbiddenException('权限不足');
  }

  /** 当前操作者可写的学生：仅持有 TEACHER 角色时取其当前班主任范围。 */
  private async writableStudentIds(client: Client, actorId: string): Promise<string[]> {
    const row = await client.user.findFirst({
      where: {
        id: actorId,
        deletedAt: null,
        status: 'ACTIVE',
        roles: { some: { role: { code: 'TEACHER' } } },
      },
      select: { id: true },
    });
    return row ? resolveHomeroomTeacherStudentIds(client, actorId) : [];
  }

  private scope(client: Client, actorId: string, role: RoleCode) {
    if (role === RoleCode.Admin || role === RoleCode.Principal) return Promise.resolve(null);
    return role === RoleCode.Coordinator
      ? resolveHomeroomCoordinatorStudentIds(client, actorId)
      : resolveHomeroomTeacherStudentIds(client, actorId);
  }

  private async creationContext(client: Client, dto: CreateTakeoutPermissionDto, actorId: string) {
    if (
      !Array.isArray(dto.studentIds) ||
      !dto.studentIds.length ||
      dto.studentIds.length > 300 ||
      new Set(dto.studentIds).size !== dto.studentIds.length
    )
      throw new BadRequestException('请选择不重复的学生');
    const ids = await resolveHomeroomTeacherStudentIds(client, actorId);
    if (dto.studentIds.some((id) => !ids.includes(id))) throw new ForbiddenException('权限不足');
    const enrollments = await client.homeroomStudentEnrollment.findMany({
      where: {
        studentId: { in: dto.studentIds },
        activeKey: { not: null },
        homeroomClass: { is: { classType: 'HOMEROOM', deletedAt: null, archivedAt: null } },
      },
      select: { studentId: true, homeroomClassId: true },
    });
    if (dto.studentIds.some((id) => !enrollments.some((item) => item.studentId === id)))
      throw new ForbiddenException('权限不足');
    const today = schoolDateKey();
    const years = await client.academicYear.findMany({
      where: { isActive: true, status: 'ACTIVE' },
      select: { startDate: true, endDate: true },
    });
    const current = years.filter(
      (year) => schoolDateKey(year.startDate) <= today && schoolDateKey(year.endDate) >= today,
    );
    if (current.length !== 1) throw new ConflictException('当前有效学年未唯一确定');
    return {
      rule: normalizeTakeoutRule(dto, today, schoolDateKey(current[0].endDate)),
      enrollments,
    };
  }

  private async managedPermission(client: Client, id: string, actorId: string) {
    const ids = await resolveHomeroomTeacherStudentIds(client, actorId);
    const row = await client.takeoutPermission.findFirst({ where: { id, studentId: { in: ids } } });
    if (!row) throw new ForbiddenException('权限不足');
    return row;
  }

  private async matchingPermission(
    client: Client,
    studentId: string,
    meal: TakeoutMeal,
    date: Date,
  ) {
    const rules = await client.takeoutPermission.findMany({
      where: {
        studentId,
        status: 'ACTIVE',
        startDate: { lte: date },
        endDate: { gte: date },
        meals: { has: meal },
        student: { is: VALID_STUDENT },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const rule = rules.find((item) => takeoutRuleMatches(item, date, meal));
    if (!rule) throw new ConflictException('学生当前不符合领取条件，请刷新名单');
    return rule;
  }

  private async currentPickup(client: Client, id: string) {
    const row = await client.takeoutPickup.findFirst({
      where: { id, pickupDate: parseTakeoutDate(schoolDateKey()) },
    });
    if (!row) throw new ForbiddenException('权限不足');
    return row;
  }

  private studentProjection(student: Student) {
    const preferred = student.preferredName?.trim();
    const alias = student.aliasName?.trim();
    return {
      studentId: student.id,
      studentName:
        preferred && alias && preferred !== alias
          ? `${preferred}（${alias}）`
          : preferred || alias || student.fullName,
      homeroomClassName: student.homeroomStudentEnrollments[0]?.homeroomClass.name ?? null,
    };
  }

  private permissionProjection(row: TakeoutPermission) {
    return {
      id: row.id,
      studentId: row.studentId,
      type: row.type,
      startDate: row.startDate.toISOString().slice(0, 10),
      endDate: row.endDate.toISOString().slice(0, 10),
      weekdays: row.weekdays,
      meals: row.meals,
      status: row.status,
      note: row.note,
      createdById: row.createdById,
      createdAt: row.createdAt,
      revokedById: row.revokedById,
      revokedAt: row.revokedAt,
    };
  }

  private pickupProjection(row: Pickup) {
    return {
      ...this.studentProjection(row.student),
      ...(row.status === 'CONFIRMED' ? { pickupId: row.id } : {}),
      meal: row.meal,
      status: row.status,
      confirmedAt: row.confirmedAt,
      confirmedByName: row.confirmedBy.fullName,
    };
  }

  private audit(
    tx: Prisma.TransactionClient,
    event: string,
    actorId: string,
    row: TakeoutPermission | TakeoutPickup,
    requestId: string,
  ) {
    const permission = 'type' in row;
    return tx.auditLog.create({
      data: {
        event,
        actorId,
        targetType: permission ? 'TakeoutPermission' : 'TakeoutPickup',
        targetId: row.id,
        metadata: permission
          ? {
              requestId,
              studentId: row.studentId,
              type: row.type,
              startDate: row.startDate.toISOString().slice(0, 10),
              endDate: row.endDate.toISOString().slice(0, 10),
              meals: row.meals,
              weekdays: row.weekdays,
            }
          : {
              requestId,
              studentId: row.studentId,
              permissionId: row.permissionId,
              pickupDate: row.pickupDate.toISOString().slice(0, 10),
              meal: row.meal,
            },
      },
    });
  }

  private key(key: string) {
    if (!key || !UUID.test(key)) throw new BadRequestException('Idempotency-Key 必须是合法 UUID');
  }
  private meal(meal: TakeoutMeal) {
    if (!Object.values(TakeoutMeal).includes(meal)) throw new BadRequestException('餐次无效');
  }

  // 新模块照此编写：复验权限、幂等回执、业务变更与审计共享事务。
  private command(
    actorId: string,
    key: string,
    action: string,
    input: object,
    authorize: (tx: Prisma.TransactionClient) => Promise<void>,
    write: (tx: Prisma.TransactionClient) => Promise<string[]>,
  ) {
    const fields = Object.entries(input).sort(([a], [b]) => a.localeCompare(b));
    const fingerprint = createHash('sha256')
      .update(JSON.stringify([action, fields]))
      .digest('hex');
    return this.transaction(async (tx) => {
      await authorize(tx);
      const previous = await tx.takeoutCommand.findUnique({
        where: { actorId_key: { actorId, key } },
      });
      if (previous) {
        if (previous.fingerprint !== fingerprint)
          throw new ConflictException('此幂等键已用于其他请求');
        return { recordIds: previous.recordIds };
      }
      const recordIds = await write(tx);
      await tx.takeoutCommand.create({ data: { actorId, key, fingerprint, recordIds } });
      return { recordIds };
    });
  }

  private async transaction<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await this.prisma.$transaction(work, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        const retry =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2034' || error.code === 'P2002');
        if (!retry) throw error;
        if (attempt === 2) throw new ConflictException('领取状态并发变化，请刷新后重试');
      }
    }
    throw new ConflictException('领取状态并发变化，请刷新后重试');
  }
}
