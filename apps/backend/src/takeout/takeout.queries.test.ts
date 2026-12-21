import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { TakeoutMeal, TakeoutPermissionType, Weekday } from '@prisma/client';
import { demoId, RoleCode, RULE_PREVIEW_SIZE, schoolDate } from 'shared';
import { usePostgres } from '../../test/postgres';
import type { PrismaService } from '../prisma/prisma.service';
import { countMeals, firstPermission, pickupRows, rulePreviews } from './takeout.queries';
import { takeoutRuleMatches } from './takeout.rules';
import { TakeoutService } from './takeout.service';

describe('查询与领域规则一致', () => {
  let db: PrismaService;
  let service: TakeoutService;
  const reseed = usePostgres((client) => {
    db = client;
    service = new TakeoutService(client);
  });
  const base = {
    homeroomClassId: demoId(201),
    createdById: demoId(4),
    startDate: new Date('2003-01-05'),
    endDate: new Date('2003-01-11'),
  };

  it('跨完整一周，逐日按餐次对比规则、名单、统计和确认条件', async () => {
    const meals = Object.values(TakeoutMeal);
    const types = Object.values(TakeoutPermissionType);
    const fixtures = Array.from({ length: 16 }, (_, i) => {
      const type = types[i % types.length];
      return {
        ...base,
        id: randomUUID(),
        studentId: demoId(11 + (i % 5)),
        type,
        meals: [meals[i % 3]],
        weekdays: type === 'WEEKLY' ? [Weekday.TUESDAY, Weekday.FRIDAY] : [],
        endDate: type === 'SINGLE_DAY' ? base.startDate : base.endDate,
        status: i < 13 ? ('ACTIVE' as const) : ('REVOKED' as const),
      };
    });
    await db.takeoutPermission.createMany({ data: fixtures });
    const scope = [demoId(201)];
    for (let day = 4; day <= 12; day++) {
      const date = new Date(Date.UTC(2003, 0, day));
      const key = date.toISOString().slice(0, 10);
      const counts = await countMeals(db, scope, key);
      for (const meal of meals) {
        const matches = fixtures.filter((rule) => takeoutRuleMatches(rule, date, meal));
        const expected = new Set(matches.map(({ studentId }) => studentId));
        const rows = await pickupRows(db, scope, key, meal);
        expect(rows).toHaveLength(expected.size);
        expect(new Set(rows.map(({ studentId }) => studentId))).toEqual(expected);
        expect(counts.find((item) => item.meal === meal)?.pending ?? 0).toBe(expected.size);
        const first = await firstPermission(db, demoId(11), key, meal);
        expect(!!first).toBe(expected.has(demoId(11)));
        if (first) expect(matches.some(({ id }) => id === first.id)).toBe(true);
      }
    }
    expect(await pickupRows(db, [demoId(202)], '2003-01-05', 'LUNCH')).toEqual([]);
    expect(await countMeals(db, [demoId(202)], '2003-01-05')).toEqual([]);
  });

  it('名单默认只返回前两条，长列表和撤销历史按人单独获取', async () => {
    const teacher = demoId(4);
    const studentId = demoId(15);
    await db.takeoutPermission.createMany({
      data: Array.from({ length: 8 }, (_, i) => ({
        ...base,
        studentId,
        type: 'DATE_RANGE' as const,
        meals: [TakeoutMeal.DINNER],
        weekdays: [],
        createdAt: new Date(Date.UTC(2002, 11, i + 1)),
        note: '规则 ' + i,
      })),
    });
    const { students } = await service.roster({ search: '学生 E' }, teacher, RoleCode.Teacher);
    const all = await service.permissions(
      { studentId, status: 'ACTIVE' },
      teacher,
      RoleCode.Teacher,
    );
    expect(all.length).toBeGreaterThan(7);
    expect(students[0].activeCount).toBe(all.length);
    expect(students[0].permissions.map(({ id }) => id)).toEqual(
      all.slice(0, RULE_PREVIEW_SIZE).map(({ id }) => id),
    );
  });

  it('数据库按人截断预览，保留精确计数、每周条件和创建人，区分已撤销与无规则', async () => {
    const studentId = demoId(18);
    const revokedId = demoId(19);
    const row = {
      ...base,
      studentId,
      homeroomClassId: demoId(202),
      createdById: demoId(5),
      type: TakeoutPermissionType.WEEKLY,
      meals: [TakeoutMeal.BREAKFAST, TakeoutMeal.LUNCH],
      weekdays: [Weekday.MONDAY, Weekday.WEDNESDAY],
    };
    await db.takeoutPermission.createMany({
      data: [
        ...Array.from({ length: 50 }, (_, index) => ({ ...row, note: String(index) })),
        {
          ...row,
          studentId: revokedId,
          status: 'REVOKED',
          revokedAt: new Date(),
          revokedById: demoId(5),
        },
      ],
    });
    const preview = await rulePreviews(db, [studentId, revokedId, demoId(20)]);
    expect(preview).toHaveLength(RULE_PREVIEW_SIZE + 1);
    expect(preview.filter((item) => item.studentId === studentId)).toHaveLength(RULE_PREVIEW_SIZE);
    expect(preview.find((item) => item.studentId === revokedId)).toMatchObject({
      id: null,
      activeCount: 0,
      revokedCount: 1,
    });
    const actor = [demoId(5), RoleCode.Teacher] as const;
    const { students } = await service.roster({}, ...actor);
    const all = await service.permissions({ studentId, status: 'ACTIVE' }, ...actor);
    const student = students.find((item) => item.studentId === studentId);
    expect(student?.activeCount).toBe(50);
    expect(student?.permissions.map((rule) => ({ ...rule, revokedByName: null }))).toEqual(
      all.slice(0, RULE_PREVIEW_SIZE),
    );
  });

  it('重复初始化不覆盖停用、撤权和撤销记录，极端时区的学年边界仍是当地 9 月和 8 月', async () => {
    const userId = demoId(8);
    const id = demoId(501);
    const original = await db.takeoutPermission.findUniqueOrThrow({ where: { id } });
    await db.userRole.deleteMany({ where: { userId } });
    await db.user.update({ where: { id: userId }, data: { status: 'INACTIVE' } });
    await db.takeoutPermission.update({
      where: { id },
      data: { status: 'REVOKED', revokedAt: new Date(), revokedById: demoId(4) },
    });
    for (const zone of ['Pacific/Kiritimati', 'America/Los_Angeles']) {
      reseed(zone);
      const [year] = await service.academicYears();
      expect(schoolDate(year.startDate, zone)).toMatch(/-09-01$/);
      expect(schoolDate(year.endDate, zone)).toMatch(/-08-31$/);
      const second = await db.takeoutPermission.findUniqueOrThrow({ where: { id: demoId(502) } });
      expect(second.startDate.toISOString().slice(0, 10)).toBe(schoolDate(year.startDate, zone));
      expect(second.endDate.toISOString().slice(0, 10)).toBe(schoolDate(year.endDate, zone));
    }
    expect(await db.user.count()).toBe(19);
    expect(await db.userRole.count({ where: { userId } })).toBe(0);
    expect(await db.user.findUnique({ where: { id: userId } })).toMatchObject({
      status: 'INACTIVE',
    });
    expect(await db.takeoutPermission.findUnique({ where: { id } })).toMatchObject({
      status: 'REVOKED',
      startDate: original.startDate,
      endDate: original.endDate,
    });
  });
});
