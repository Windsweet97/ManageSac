import { usePostgres } from '../../test/postgres';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { demoId, RoleCode, MAX_STUDENTS, ROSTER_PAGE_SIZE, weekdayAt } from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import { TemplateService } from '../modules/_template/template.service';
import { schoolDateKey } from '../common/utils/school-date';
import { TakeoutService } from './takeout.service';

describe('独立数据库模式中的领取流程', () => {
  let db: PrismaService;
  let service: TakeoutService;

  const teacher = demoId(4),
    guard = demoId(9),
    student = demoId(12);
  const dto = {
    studentIds: [student],
    type: 'SINGLE_DAY' as const,
    startDate: schoolDateKey(),
    meals: ['LUNCH' as const],
  };
  usePostgres((client) => {
    db = client;
    service = new TakeoutService(client);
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

  it('分页、姓名和班级过滤不扩大范围，未分班仅对全校角色可见', async () => {
    const admin = demoId(1);
    const get = (query = {}) => service.roster(query, teacher, RoleCode.Teacher);
    const first = await get();
    expect(first).toMatchObject({ total: 5, page: 1, canManage: true, date: dto.startDate });
    expect(first.classes).toEqual([{ id: demoId(201), name: '示例一班' }]);
    expect(first.targets).toHaveLength(5);
    expect(first.students[0].permissions[0].createdByName).toBe('示例教师 A');
    expect((await get({ homeroom: demoId(202) })).students).toEqual([]);
    expect((await get({ homeroom: 'unassigned' })).students).toEqual([]);
    expect((await get({ search: '%' })).total).toBe(0);
    expect((await get({ search: '_' })).total).toBe(0);
    expect((await get({ search: '学生 b' })).targets).toMatchObject([{ studentId: student }]);
    const other = await service.roster({ homeroom: demoId(202), page: 50 }, admin, RoleCode.Admin);
    expect(other).toMatchObject({ total: 5, canManage: false, page: 1, targets: [] });
    expect(other.students.every(({ manageable }) => !manageable)).toBe(true);
    const { id: roleId } = await db.role.findUniqueOrThrow({ where: { code: 'STUDENT' } });
    const outsider = await db.user.create({
      data: {
        email: 'unassigned@example.invalid',
        fullName: '未分班学生',
        preferredName: '  小林 ',
        aliasName: ' Lin ',
        roles: { create: { roleId } },
      },
    });
    try {
      const page = await service.roster(
        { homeroom: 'unassigned', search: 'lin' },
        admin,
        RoleCode.Admin,
      );
      expect(page.classes).toContainEqual({ id: 'unassigned', name: '未分班' });
      expect(page.students).toMatchObject([
        { studentName: '小林（Lin）', homeroomClassName: null },
      ]);
      expect((await get({ search: 'Lin' })).total).toBe(0);
    } finally {
      await db.user.delete({ where: { id: outsider.id } });
    }
  });

  it('重复规则、每周条件、停用学生在工作台和今日名单中保持一致', async () => {
    const date = new Date(dto.startDate + 'T00:00:00Z');
    const tomorrow = new Date(date.getTime() + 86400000);
    const tests = [weekdayAt(date), weekdayAt(date), weekdayAt(tomorrow)];
    const rules = await Promise.all(
      tests.map((day, i) =>
        service.createPermissions(
          { ...dto, studentIds: [demoId(i === 2 ? 15 : 14)], type: 'WEEKLY', weekdays: [day] },
          teacher,
          RoleCode.Teacher,
          randomUUID(),
        ),
      ),
    );
    const read = () => service.today('LUNCH', teacher, RoleCode.Teacher);
    const count = async () =>
      (await service.overview(teacher, RoleCode.Teacher)).meals.find(
        ({ meal }) => meal === 'LUNCH',
      )!;
    try {
      expect((await read()).pending.map((row) => row.studentId)).toEqual([demoId(11), demoId(14)]);
      expect(await count()).toEqual({ meal: 'LUNCH', pending: 2, confirmed: 0 });
      await db.user.update({ where: { id: demoId(14) }, data: { status: 'INACTIVE' } });
      expect((await count()).pending).toBe(1);
      expect((await read()).pending).toHaveLength(1);
      await expect(
        service.revokePermission(rules[0].recordIds[0], teacher, RoleCode.Teacher, randomUUID()),
      ).rejects.toThrow('权限不足');
    } finally {
      await db.user.update({ where: { id: demoId(14) }, data: { status: 'ACTIVE' } });
      for (const {
        recordIds: [id],
      } of rules)
        await service.revokePermission(id, teacher, RoleCode.Teacher, randomUUID());
    }
    const roster = await service.roster({ search: '学生 D' }, teacher, RoleCode.Teacher);
    expect(roster.students[0]).toMatchObject({ revokedCount: 2, permissions: [] });
    const history = await service.permissions(
      { studentId: demoId(14), status: 'REVOKED' },
      teacher,
      RoleCode.Teacher,
    );
    expect(history).toHaveLength(2);
    expect(history[0].revokedByName).toBe('示例教师 A');
  });

  it('审计失败时，放行规则和幂等回执都回滚', async () => {
    const failing = db.$extends({
      query: {
        auditLog: {
          createMany() {
            throw new Error('模拟审计写入失败');
          },
        },
      },
    });
    const key = randomUUID();
    const broken = new TakeoutService(failing as unknown as PrismaService);
    await expect(broken.createPermissions(dto, teacher, RoleCode.Teacher, key)).rejects.toThrow(
      '模拟审计',
    );
    expect(await db.takeoutPermission.count({ where: { studentId: student } })).toBe(0);
    expect(await db.takeoutCommand.count({ where: { key } })).toBe(0);
  });

  it('拒绝重复、空批次、超过 300 人的请求以及混合门岗身份', async () => {
    for (const studentIds of [
      [],
      [student, student],
      Array.from({ length: 301 }, () => randomUUID()),
    ]) {
      await expect(
        service.createPermissions({ ...dto, studentIds }, teacher, RoleCode.Teacher, randomUUID()),
      ).rejects.toMatchObject({ status: 400 });
    }
    const extra = await db.userRole.create({
      data: { user: { connect: { id: guard } }, role: { connect: { code: 'TEACHER' } } },
    });
    try {
      await expect(service.today('LUNCH', guard, RoleCode.SecurityGuard)).rejects.toThrow(
        '权限不足',
      );
      await expect(service.students(guard, RoleCode.Teacher)).rejects.toThrow('权限不足');
    } finally {
      await db.userRole.delete({ where: { id: extra.id } });
    }
  });

  it('允许兼任班主任的管理者查看全校，设置仅限本班', async () => {
    const access = await db.userRole.create({
      data: { user: { connect: { id: teacher } }, role: { connect: { code: 'ADMIN' } } },
    });
    try {
      const page = await service.roster({}, teacher, RoleCode.Admin);
      expect(page.students).toHaveLength(10);
      expect(page.targets).toHaveLength(5);
      expect(page.students.filter((row) => row.manageable)).toHaveLength(5);
      await expect(
        service.createPermissions(
          { ...dto, studentIds: [demoId(20)] },
          teacher,
          RoleCode.Admin,
          randomUUID(),
        ),
      ).rejects.toThrow('权限不足');
    } finally {
      await db.userRole.delete({ where: { id: access.id } });
    }
  });

  it('协调员兼任教师时，写入须同时在年级和班主任范围内', async () => {
    const added = await db.userRole.create({
      data: { user: { connect: { id: teacher } }, role: { connect: { code: 'COORDINATOR' } } },
    });
    const scope = await db.coordinatorScope.create({
      data: { coordinatorId: teacher, scopeType: 'GRADE', scopeId: '10' },
    });
    const role = RoleCode.Coordinator;
    const key = randomUUID();
    try {
      expect(await service.roster({}, teacher, role)).toMatchObject({ total: 5, canManage: false });
      await expect(
        service.authorizeWrite('createPermissions', dto, '', teacher, role, key),
      ).rejects.toMatchObject({ status: 403 });
      await expect(service.createPermissions(dto, teacher, role, key)).rejects.toMatchObject({
        status: 403,
      });
      await expect(service.revokePermission(demoId(501), teacher, role, key)).rejects.toMatchObject(
        { status: 403 },
      );
      await db.coordinatorScope.update({ where: { id: scope.id }, data: { scopeId: '9' } });
      await service.authorizeWrite('createPermissions', dto, '', teacher, role, key);
      expect(await service.roster({}, teacher, role)).toMatchObject({ total: 5, canManage: true });
    } finally {
      await db.coordinatorScope.delete({ where: { id: scope.id } });
      await db.userRole.delete({ where: { id: added.id } });
    }
  });

  it('旧名单跨日提交时返回冲突，次日也有规则的学生不产生领取或回执', async () => {
    const key = randomUUID();
    await expect(
      service.confirmPickup(
        { studentId: demoId(11), meal: 'LUNCH' },
        guard,
        RoleCode.SecurityGuard,
        key,
        randomUUID(),
        '2000-01-01',
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(await db.takeoutCommand.count({ where: { actorId: guard, key } })).toBe(0);
    expect(await db.takeoutPickup.count({ where: { studentId: demoId(11) } })).toBe(0);
  });

  it('空年级范围返回空名单，清理测试范围后支持规范化年级', async () => {
    const coordinator = demoId(3);
    const scope = await db.coordinatorScope.findFirstOrThrow({
      where: { coordinatorId: coordinator },
    });
    try {
      await db.coordinatorScope.update({ where: { id: scope.id }, data: { scopeId: '' } });
      const none = await service.roster({}, coordinator, RoleCode.Coordinator);
      expect(none).toMatchObject({ total: 0, targets: [], classes: [] });
      expect(await service.today('LUNCH', coordinator, RoleCode.Coordinator)).toMatchObject({
        pending: [],
        confirmed: [],
      });
      const overview = await service.overview(coordinator, RoleCode.Coordinator);
      expect(
        overview.meals.every(({ pending, confirmed }) => pending === 0 && confirmed === 0),
      ).toBe(true);
      await db.coordinatorScope.update({ where: { id: scope.id }, data: { scopeId: 'Grade 9' } });
      expect((await service.roster({}, coordinator, RoleCode.Coordinator)).total).toBe(5);
    } finally {
      await db.coordinatorScope.update({
        where: { id: scope.id },
        data: { scopeId: scope.scopeId },
      });
    }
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
    await service.authorizeWrite(
      'confirmPickup',
      dto,
      '',
      guard,
      RoleCode.SecurityGuard,
      randomUUID(),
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

  it('300 人批量写入跨页全选，逐人审计，回执按输入顺序，同键重放不重复落库', async () => {
    const role = await db.role.findUniqueOrThrow({ where: { code: 'STUDENT' } });
    const students = Array.from({ length: MAX_STUDENTS }, (_, index) => ({
      id: randomUUID(),
      email: 'bulk-' + index + '@example.invalid',
      fullName: '批量学生 ' + String(index).padStart(3, '0'),
    }));
    await db.user.createMany({ data: students });
    await db.userRole.createMany({
      data: students.map(({ id }) => ({ userId: id, roleId: role.id })),
    });
    await db.homeroomStudentEnrollment.createMany({
      data: students.map(({ id }) => ({
        studentId: id,
        homeroomClassId: demoId(201),
        activeKey: id,
        createdById: demoId(1),
      })),
    });
    const unfiltered = await service.roster({}, teacher, RoleCode.Teacher);
    expect(unfiltered.targets).toBeNull();
    const page = await service.roster({ search: '批量学生', page: 2 }, teacher, RoleCode.Teacher);
    expect(page.total).toBe(MAX_STUDENTS);
    expect(page.targets).toHaveLength(MAX_STUDENTS);
    expect(page.students).toHaveLength(ROSTER_PAGE_SIZE);
    expect(page.students[0].studentId).toBe(students[ROSTER_PAGE_SIZE].id);
    const key = randomUUID(),
      requestId = randomUUID();
    const studentIds = students.map(({ id }) => id).reverse();
    const create = () =>
      service.createPermissions({ ...dto, studentIds }, teacher, RoleCode.Teacher, key, requestId);
    const first = await create();
    expect(await create()).toEqual(first);
    expect(first.recordIds).toHaveLength(MAX_STUDENTS);
    const logs = await db.auditLog.findMany({ where: { targetId: { in: first.recordIds } } });
    const byId = new Map(logs.map((row) => [row.targetId, row.metadata]));
    expect(logs).toHaveLength(MAX_STUDENTS);
    first.recordIds.forEach((id, index) =>
      expect(byId.get(id)).toMatchObject({ studentId: studentIds[index], requestId }),
    );
  });
});
