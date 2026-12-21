import { randomUUID } from 'node:crypto';
import { ConflictException, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Prisma, type TakeoutMeal } from '@prisma/client';
import { RoleCode } from 'shared';
import { firstPermission } from './takeout.queries';
import { schoolDateKey } from '../common/utils/school-date';
import { PrismaService } from '../prisma/prisma.service';
import type {
  ConfirmTakeoutPickupDto,
  CreateTakeoutPermissionDto,
  TakeoutPermissionQueryDto,
  TakeoutRosterQueryDto,
} from './dto/takeout.dto';
import {
  managedEnrollments,
  managedPermission,
  readAccess,
  requireGuard,
  writeScope,
} from './takeout.access';
import { permissionAudit, pickupAudit, runCommand, validateKey } from './takeout.command';
import { loadOverview, loadToday, validateMeal } from './takeout.daily';
import { listPermissions, listStudents, loadRoster } from './takeout.roster';
import { normalizeTakeoutRule, parseTakeoutDate } from './takeout.rules';

export type WriteAction = 'createPermissions' | 'revokePermission' | 'confirmPickup' | 'voidPickup';
type Tx = Prisma.TransactionClient;

@Injectable()
export class TakeoutService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async authorizeWrite(
    action: WriteAction,
    body: CreateTakeoutPermissionDto,
    id: string,
    actorId: string,
    role: RoleCode,
    key: string,
  ) {
    validateKey(key);
    if (action === 'confirmPickup' || action === 'voidPickup') {
      await requireGuard(this.prisma, actorId, role);
      return;
    }
    const scope = await writeScope(this.prisma, actorId, role);
    if (action === 'createPermissions')
      await managedEnrollments(this.prisma, body?.studentIds, scope);
    else await managedPermission(this.prisma, id, scope);
  }

  academicYears() {
    return this.prisma.academicYear.findMany({
      where: { isActive: true, status: 'ACTIVE' },
      select: { id: true, isActive: true, status: true, startDate: true, endDate: true },
    });
  }

  async students(actorId: string, role: RoleCode) {
    return this.snapshot(async (tx) => listStudents(tx, await readAccess(tx, actorId, role)));
  }

  async permissions(query: TakeoutPermissionQueryDto, actorId: string, role: RoleCode) {
    return this.snapshot(async (tx) =>
      listPermissions(tx, await readAccess(tx, actorId, role), query),
    );
  }

  roster(query: TakeoutRosterQueryDto, actorId: string, role: RoleCode) {
    return this.snapshot(async (tx) => loadRoster(tx, await readAccess(tx, actorId, role), query));
  }

  overview(actorId: string, role: RoleCode) {
    return this.snapshot(async (tx) => {
      const { visible } = await readAccess(tx, actorId, role);
      return loadOverview(tx, visible);
    });
  }

  today(meal: TakeoutMeal | undefined, actorId: string, role: RoleCode) {
    return this.snapshot(async (tx) => {
      if (role === RoleCode.SecurityGuard) {
        await requireGuard(tx, actorId, role);
        return loadToday(tx, null, meal);
      }
      const { visible } = await readAccess(tx, actorId, role);
      return loadToday(tx, visible, meal);
    });
  }

  // 让计数、名单和在班关系来自同一快照，避免并发领取时学生同时出现在两栏。
  private snapshot<T>(read: (tx: Tx) => Promise<T>) {
    return this.prisma.$transaction(read, {
      isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
    });
  }

  async createPermissions(
    dto: CreateTakeoutPermissionDto,
    actorId: string,
    role: RoleCode,
    key: string,
    requestId = key,
  ) {
    return runCommand(this.prisma, {
      actorId,
      key,
      action: 'create',
      input: dto,
      authorize: async (tx) => {
        const scope = await writeScope(tx, actorId, role);
        return managedEnrollments(tx, dto.studentIds, scope);
      },
      write: async (tx, classes) => {
        const rule = await this.newRule(tx, dto);
        // 提前分配编号，回执顺序与输入一致，审计不依赖数据库返回顺序。
        const rows = dto.studentIds.map((studentId) => ({
          ...rule,
          id: randomUUID(),
          studentId,
          createdById: actorId,
          homeroomClassId: classes.get(studentId)!,
        }));
        await tx.takeoutPermission.createMany({ data: rows });
        await tx.auditLog.createMany({
          data: rows.map((row) =>
            permissionAudit('TAKEOUT_PERMISSION_CREATED', row, actorId, requestId),
          ),
        });
        return rows.map(({ id }) => id);
      },
    });
  }

  private async newRule(tx: Tx, dto: CreateTakeoutPermissionDto) {
    const today = schoolDateKey();
    const years = await tx.academicYear.findMany({
      where: { isActive: true, status: 'ACTIVE' },
      select: { startDate: true, endDate: true },
    });
    const current = years.filter(
      (year) => schoolDateKey(year.startDate) <= today && schoolDateKey(year.endDate) >= today,
    );
    if (current.length !== 1) throw new ConflictException('当前有效学年未唯一确定');
    return normalizeTakeoutRule(dto, today, schoolDateKey(current[0].endDate));
  }

  async revokePermission(
    id: string,
    actorId: string,
    role: RoleCode,
    key: string,
    requestId = key,
  ) {
    return runCommand(this.prisma, {
      actorId,
      key,
      action: 'revoke',
      input: { id },
      authorize: async (tx) => {
        const scope = await writeScope(tx, actorId, role);
        return managedPermission(tx, id, scope);
      },
      write: async (tx, row) => {
        if (row.status === 'REVOKED') return [id];
        const changed = await tx.takeoutPermission.updateMany({
          where: { id, status: 'ACTIVE' },
          data: { status: 'REVOKED', revokedById: actorId, revokedAt: new Date() },
        });
        if (changed.count)
          await tx.auditLog.create({
            data: permissionAudit('TAKEOUT_PERMISSION_REVOKED', row, actorId, requestId),
          });
        return [id];
      },
    });
  }

  async confirmPickup(
    dto: ConfirmTakeoutPickupDto,
    actorId: string,
    role: RoleCode,
    key: string,
    requestId = key,
    expectedDate?: string,
  ) {
    validateMeal(dto.meal);
    return runCommand(this.prisma, {
      actorId,
      key,
      action: 'confirm',
      input: expectedDate === undefined ? dto : { ...dto, expectedDate },
      authorize: (tx) => requireGuard(tx, actorId, role),
      write: async (tx) => {
        const date = schoolDateKey();
        // 跨午夜时同一学生可能也有次日规则。旧名单不能确认次日领取。
        if (expectedDate !== undefined && expectedDate !== date)
          throw new ConflictException('学校日期已变化，请刷新后重新核对');
        const pickupDate = parseTakeoutDate(date);
        const { studentId, meal } = dto;
        const rule = await firstPermission(tx, studentId, date, meal);
        if (!rule) throw new ConflictException('学生当前不符合领取条件，请刷新名单');
        const activeKey = [studentId, date, meal].join(':');
        const existing = await tx.takeoutPickup.findUnique({
          where: { activeKey },
          select: { id: true },
        });
        if (existing) return [existing.id];
        const row = await tx.takeoutPickup.create({
          data: {
            studentId,
            meal,
            pickupDate,
            permissionId: rule.id,
            activeKey,
            confirmedById: actorId,
          },
        });
        await tx.auditLog.create({
          data: pickupAudit('TAKEOUT_PICKUP_CONFIRMED', row, actorId, requestId),
        });
        return [row.id];
      },
    });
  }

  async voidPickup(id: string, actorId: string, role: RoleCode, key: string, requestId = key) {
    return runCommand(this.prisma, {
      actorId,
      key,
      action: 'void',
      input: { id },
      authorize: async (tx) => {
        await requireGuard(tx, actorId, role);
        const row = await tx.takeoutPickup.findFirst({
          where: { id, pickupDate: parseTakeoutDate(schoolDateKey()) },
        });
        if (!row) throw new ForbiddenException('权限不足');
        return row;
      },
      write: async (tx, row) => {
        if (row.status === 'VOIDED') return [id];
        const changed = await tx.takeoutPickup.updateMany({
          where: { id, pickupDate: parseTakeoutDate(schoolDateKey()), status: 'CONFIRMED' },
          data: { status: 'VOIDED', activeKey: null, voidedById: actorId, voidedAt: new Date() },
        });
        if (!changed.count) throw new ForbiddenException('权限不足');
        await tx.auditLog.create({
          data: pickupAudit('TAKEOUT_PICKUP_VOIDED', row, actorId, requestId),
        });
        return [id];
      },
    });
  }
}
