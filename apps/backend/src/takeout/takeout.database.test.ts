import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { demoId, RoleCode } from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import { TemplateService } from '../modules/_template/template.service';
import { schoolDateKey } from '../common/utils/school-date';
import { TakeoutService } from './takeout.service';

const databaseUrl = process.env.DATABASE_URL;
const root = resolve(__dirname, '../../../..');
const schema = 'demo_test_' + randomUUID().replaceAll('-', '');
const probe = new PrismaClient();
async function canConnect() {
  if (!databaseUrl) return false;
  try {
    await probe.$connect();
    return true;
  } catch (error) {
    if (
      ['P1000', 'P1001', 'P1002', 'P1003', 'P1017'].includes(
        (error as { errorCode?: string }).errorCode ?? '',
      )
    )
      return false;
    throw error;
  } finally {
    await probe.$disconnect();
  }
}
let available = false;

describe('独立数据库模式中的领取流程', () => {
  let db: PrismaService;
  let service: TakeoutService;
  let created = false;
  const teacher = demoId(4),
    guard = demoId(9),
    student = demoId(12);
  const dto = {
    studentIds: [student],
    type: 'SINGLE_DAY' as const,
    startDate: schoolDateKey(),
    meals: ['LUNCH' as const],
  };
  beforeEach((ctx) => {
    if (!available) ctx.skip();
  });
  beforeAll(async () => {
    available = await canConnect();
    if (!available) {
      console.info('数据库未连接，跳过 PostgreSQL 集成测试。');
      return;
    }
    const url = new URL(databaseUrl!);
    url.searchParams.set('schema', schema);
    // 测试仅操作本次生成的独立模式。迁移或种子错误必须使测试失败。
    await probe.$executeRawUnsafe('CREATE SCHEMA "' + schema + '"');
    created = true;
    const options = {
      cwd: root,
      env: { ...process.env, DATABASE_URL: url.href },
      stdio: 'pipe' as const,
    };
    execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], options);
    execFileSync('pnpm', ['run', 'seed'], options);
    db = new PrismaService({ datasourceUrl: url.href });
    service = new TakeoutService(db);
  }, 60000);
  afterAll(async () => {
    await db?.$disconnect();
    if (created) await probe.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE');
    await probe.$disconnect();
  });

  it('教师、协调员及全校只读角色读取各自范围', async () => {
    expect(await service.students(teacher, RoleCode.Teacher)).toHaveLength(5);
    expect(await service.students(demoId(1), RoleCode.Admin)).toHaveLength(10);
    expect(await service.students(demoId(2), RoleCode.Principal)).toHaveLength(10);
    const scoped = await service.students(demoId(3), RoleCode.Coordinator);
    expect(scoped).toHaveLength(5);
    expect(scoped.every((row) => !row.manageable && row.homeroomClassName === '示例一班')).toBe(
      true,
    );
    expect(await service.academicYears()).toHaveLength(1);
    expect(await service.permissions({ status: 'ACTIVE' }, teacher, RoleCode.Teacher)).toHaveLength(
      1,
    );
    await expect(
      service.permissions({ studentId: demoId(20) }, teacher, RoleCode.Teacher),
    ).rejects.toThrow('权限不足');
    for (const [id, role] of [
      [6, RoleCode.Parent],
      [11, RoleCode.Student],
      [8, RoleCode.DormManager],
      [9, RoleCode.SecurityGuard],
    ] as const) {
      await expect(service.students(demoId(id), role)).rejects.toThrow('权限不足');
    }
  });

  it('模板只返回家长关联孩子、学生本人和教师当前班级', async () => {
    const template = new TemplateService(db);
    for (const [id, role] of [
      [6, RoleCode.Parent],
      [11, RoleCode.Student],
    ] as const) {
      expect(await template.students(demoId(id), role, 25)).toEqual([
        { id: demoId(11), fullName: '示例学生 A' },
      ]);
    }
    expect(await template.students(teacher, RoleCode.Teacher, 25)).toHaveLength(5);
  });

  it('混入班外学生时整批拒绝，管理角色无法代设', async () => {
    const mixed = { ...dto, studentIds: [student, demoId(20)] };
    await expect(
      service.authorizeWrite(
        'createPermissions',
        mixed,
        '',
        teacher,
        RoleCode.Teacher,
        randomUUID(),
      ),
    ).rejects.toThrow('权限不足');
    await expect(
      service.createPermissions(mixed, teacher, RoleCode.Teacher, randomUUID()),
    ).rejects.toThrow('权限不足');
    await expect(
      service.createPermissions(dto, demoId(1), RoleCode.Admin, randomUUID()),
    ).rejects.toThrow('权限不足');
    await expect(
      service.createPermissions(dto, teacher, RoleCode.Teacher, 'invalid'),
    ).rejects.toThrow('UUID');
    expect(await db.takeoutPermission.count({ where: { studentId: student } })).toBe(0);
  });

  it('转班后旧班主任无法重放写入，新班主任可撤销原规则', async () => {
    const transferring = demoId(13);
    const key = randomUUID();
    const input = { ...dto, studentIds: [transferring] };
    const result = await service.createPermissions(input, teacher, RoleCode.Teacher, key);
    const enrollment = await db.homeroomStudentEnrollment.findFirstOrThrow({
      where: { studentId: transferring, activeKey: { not: null } },
    });
    await db.$transaction([
      db.homeroomStudentEnrollment.update({
        where: { id: enrollment.id },
        data: { effectiveTo: new Date(), activeKey: null },
      }),
      db.homeroomStudentEnrollment.create({
        data: {
          studentId: transferring,
          homeroomClassId: demoId(202),
          createdById: demoId(1),
          activeKey: enrollment.activeKey,
        },
      }),
    ]);
    await expect(service.createPermissions(input, teacher, RoleCode.Teacher, key)).rejects.toThrow(
      '权限不足',
    );
    await expect(
      service.revokePermission(result.recordIds[0], teacher, RoleCode.Teacher, randomUUID()),
    ).rejects.toThrow('权限不足');
    expect(
      await service.revokePermission(
        result.recordIds[0],
        demoId(5),
        RoleCode.Teacher,
        randomUUID(),
      ),
    ).toEqual(result);
  });

  it('并发重放、领取、撤销和审计保持一致', async () => {
    const key = randomUUID(),
      pickup = { studentId: student, meal: 'LUNCH' as const };
    await service.authorizeWrite('createPermissions', dto, '', teacher, RoleCode.Teacher, key);
    const create = () => service.createPermissions(dto, teacher, RoleCode.Teacher, key);
    const [first, replay] = await Promise.all([create(), create()]);
    expect(first).toEqual(replay);
    await expect(
      service.createPermissions({ ...dto, note: '另一个请求' }, teacher, RoleCode.Teacher, key),
    ).rejects.toThrow('幂等键');
    const permissionId = first.recordIds[0];
    const daily = () => service.today('LUNCH', guard, RoleCode.SecurityGuard);
    const pending = (await daily()).pending.find((row) => row.studentId === student)!;
    expect(Object.keys(pending).sort()).toEqual(
      [
        'studentId',
        'studentName',
        'homeroomClassName',
        'meal',
        'status',
        'confirmedAt',
        'confirmedByName',
      ].sort(),
    );
    const confirm = () =>
      service.confirmPickup(pickup, guard, RoleCode.SecurityGuard, randomUUID());
    const [a, b] = await Promise.all([confirm(), confirm()]);
    expect(a).toEqual(b);
    const pickupId = a.recordIds[0];
    expect((await daily()).confirmed.find((row) => row.studentId === student)?.pickupId).toBe(
      pickupId,
    );
    await service.voidPickup(pickupId, guard, RoleCode.SecurityGuard, randomUUID());
    expect((await daily()).pending.some((row) => row.studentId === student)).toBe(true);
    const second = await confirm();
    expect(second.recordIds[0]).not.toBe(pickupId);
    await expect(
      service.revokePermission(permissionId, demoId(5), RoleCode.Teacher, randomUUID()),
    ).rejects.toThrow('权限不足');
    const revokeKey = randomUUID();
    await service.authorizeWrite(
      'revokePermission',
      dto,
      permissionId,
      teacher,
      RoleCode.Teacher,
      revokeKey,
    );
    await service.revokePermission(permissionId, teacher, RoleCode.Teacher, revokeKey);
    await service.revokePermission(permissionId, teacher, RoleCode.Teacher, revokeKey);
    expect((await daily()).confirmed.some((row) => row.studentId === student)).toBe(true);
    await service.voidPickup(second.recordIds[0], guard, RoleCode.SecurityGuard, randomUUID());
    expect((await daily()).pending.some((row) => row.studentId === student)).toBe(false);
    await expect(confirm()).rejects.toThrow('领取条件');
    const audit = await db.auditLog.findMany({
      where: { targetId: { in: [permissionId, pickupId, second.recordIds[0]] } },
    });
    expect(audit.map((row) => row.event).sort()).toEqual(
      [
        'TAKEOUT_PERMISSION_CREATED',
        'TAKEOUT_PERMISSION_REVOKED',
        'TAKEOUT_PICKUP_CONFIRMED',
        'TAKEOUT_PICKUP_CONFIRMED',
        'TAKEOUT_PICKUP_VOIDED',
        'TAKEOUT_PICKUP_VOIDED',
      ].sort(),
    );
  });
});
