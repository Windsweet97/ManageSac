// 在独立 PostgreSQL schema 中对编译后的服务计时，便于用同一脚本对照旧版本。
import assert from 'node:assert/strict';
import { withTestDatabase } from './isolated-database.mjs';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { performance } from 'node:perf_hooks';

const root = process.cwd();
const requireBackend = createRequire(resolve(root, 'apps/backend/package.json'));
const { PrismaClient } = requireBackend('@prisma/client');
const { demoId, RoleCode } = requireBackend('shared');
const { TakeoutService } = requireBackend('./dist/takeout/takeout.service');
const { schoolDateKey } = requireBackend('./dist/common/utils/school-date');
const today = schoolDateKey();
const date = new Date(today + 'T00:00:00Z');
const teacher = demoId(4);
const students = Array.from({ length: 1000 }, (_, index) => ({
  id: demoId(1000 + index),
  fullName: '基准学生 ' + String(index).padStart(4, '0'),
  email: 'bench-' + index + '@example.invalid',
}));
async function populate(database) {
  const { id: roleId } = await database.role.findUniqueOrThrow({ where: { code: 'STUDENT' } });
  const homeroomClassId = demoId(201);
  await database.user.createMany({ data: students });
  await database.userRole.createMany({
    data: students.map(({ id: userId }) => ({ userId, roleId })),
  });
  await database.homeroomStudentEnrollment.createMany({
    data: students.map(({ id: studentId }) => ({
      studentId,
      homeroomClassId,
      activeKey: studentId,
      createdById: teacher,
    })),
  });
  const permissions = students.flatMap(({ id: studentId }) =>
    Array.from({ length: 5 }, (_, i) => ({
      id: randomUUID(),
      studentId,
      homeroomClassId,
      createdById: teacher,
      status: i < 2 ? 'ACTIVE' : 'REVOKED',
      type: 'SINGLE_DAY',
      startDate: date,
      endDate: date,
      meals: ['LUNCH'],
      weekdays: [],
      ...(i < 2 ? {} : { revokedById: teacher, revokedAt: date }),
    })),
  );
  await database.takeoutPermission.createMany({ data: permissions });
  await database.takeoutPickup.createMany({
    data: students.slice(0, 250).map(({ id: studentId }, index) => ({
      studentId,
      pickupDate: date,
      meal: 'LUNCH',
      confirmedById: demoId(9),
      activeKey: studentId + ':' + today + ':LUNCH',
      permissionId: permissions[index * 5].id,
    })),
  });
  await database.$executeRaw`ANALYZE classes, roles, users, user_roles, homeroom_student_enrollments, takeout_permissions, takeout_pickups`;
}

function instrument(database) {
  let queries = 0;
  let inserts = 0;
  database.$on('query', ({ query }) => {
    if (/^INSERT/i.test(query.trimStart())) inserts++;
    if (/^(INSERT|SELECT|UPDATE|DELETE|WITH)/i.test(query.trimStart())) queries++;
  });

  return async function measure(label, work, check, runs = 15) {
    const times = [];
    let maxQueries = 0;
    let maxInserts = 0;
    let bytes;
    for (let i = -2; i < runs; i++) {
      queries = inserts = 0;
      const start = performance.now();
      const result = await work();
      const elapsed = performance.now() - start;
      check(result);
      if (i >= 0) {
        maxQueries = Math.max(maxQueries, queries);
        maxInserts = Math.max(maxInserts, inserts);
        times.push(elapsed);
      }
      bytes = Buffer.byteLength(JSON.stringify(result));
    }
    times.sort((a, b) => a - b);
    const percentile = (p) => +times[Math.ceil(times.length * p) - 1].toFixed(2);
    const stats = {
      label,
      runs,
      p50ms: percentile(0.5),
      p95ms: percentile(0.95),
      queries: maxQueries,
      inserts: maxInserts,
      bytes,
    };
    console.log(JSON.stringify(stats));
    return stats;
  };
}

// 大量过期但未撤销的规则仍参与计数，不能全部回传给客户端或在应用内分页。
async function measureHistory(database, service, actor, measure) {
  const query = { search: '基准学生 00' };
  const read = () => service.roster(query, ...actor);
  const { students } = await read();
  const history = students.flatMap(({ studentId }) =>
    Array.from({ length: 365 }, (_, i) => {
      const day = new Date(date.getTime() - 86_400_000 * (i + 1));
      return {
        studentId,
        homeroomClassId: demoId(201),
        createdById: teacher,
        type: 'SINGLE_DAY',
        startDate: day,
        endDate: day,
        createdAt: day,
        meals: ['DINNER'],
        weekdays: [],
      };
    }),
  );
  await database.takeoutPermission.createMany({ data: history });
  await database.$executeRaw`ANALYZE takeout_permissions`;
  const result = await measure('roster-history', read, (page) => {
    assert.equal(page.students.length, 30);
    for (const [index, row] of page.students.entries()) {
      const before = students[index];
      assert.equal(row.activeCount, before.activeCount + 365);
      assert.equal(row.revokedCount, before.revokedCount);
      assert.deepEqual(row.permissions, before.permissions);
    }
  });
  assert.ok(result.queries <= 8 && result.bytes < 50_000, '历史数据不得扩大分页预览');
}

async function run(database) {
  const service = new TakeoutService(database);
  const measure = instrument(database);
  const actor = [demoId(1), RoleCode.Admin];
  const gate = () => service.today('LUNCH', demoId(9), RoleCode.SecurityGuard);
  const daily = await measure('today', gate, (data) => {
    assert.equal(data.pending.length, 752);
    assert.equal(data.confirmed.length, 250);
  });
  if (typeof service.roster === 'function') {
    assert.equal(daily.queries, 2, '门岗只查询身份和当餐名单');
    const page = await measure(
      'roster',
      () => service.roster({}, ...actor),
      (data) => {
        assert.equal(data.total, 1010);
        assert.equal(data.students.length, 30);
      },
    );
    assert.ok(page.queries <= 8 && page.bytes < 50_000, '名单首页不应拉取全校详情');
    const summary = await measure(
      'overview',
      () => service.overview(...actor),
      (data) => {
        assert.equal(data.meals.find(({ meal }) => meal === 'LUNCH').pending, 752);
      },
    );
    assert.equal(summary.queries, 2, '全校三餐共用一次聚合');
  } else {
    await measure(
      'roster',
      () =>
        Promise.all([
          service.students(...actor),
          service.permissions({}, ...actor),
          service.today('LUNCH', ...actor),
        ]),
      ([rows, permissions]) => {
        assert.equal(rows.length, 1010);
        assert.equal(permissions.length, 5002);
      },
    );
  }
  for (const count of [1, 300]) {
    const input = {
      studentIds: students.slice(0, count).map(({ id }) => id),
      type: 'SINGLE_DAY',
      startDate: today,
      meals: ['DINNER'],
    };
    const write = await measure(
      'create-' + count,
      () => service.createPermissions(input, teacher, RoleCode.Teacher, randomUUID()),
      (data) => assert.equal(data.recordIds.length, count),
      10,
    );
    if (typeof service.roster === 'function') {
      assert.equal(write.inserts, 3, '规则、审计与回执分别只进行一次插入');
      assert.ok(write.queries <= 8, '写入次数不应随学生数量增长');
    }
  }
  assert.equal(
    await database.auditLog.count({ where: { event: 'TAKEOUT_PERMISSION_CREATED' } }),
    3612,
  );
  if (typeof service.roster === 'function') await measureHistory(database, service, actor, measure);
}

await withTestDatabase(async ({ DATABASE_URL }) => {
  const database = new PrismaClient({
    datasourceUrl: DATABASE_URL,
    log: [{ emit: 'event', level: 'query' }],
  });
  try {
    await populate(database);
    await run(database);
  } finally {
    await database.$disconnect();
  }
});
