import { PrismaClient, type Prisma } from '@prisma/client';
import {
  databaseRoles,
  DEFAULT_TIME_ZONE,
  demoId,
  demoUsers,
  mealOptions,
  RoleCode,
  roleLabels,
  schoolDate,
} from '../packages/shared/src';

const prisma = new PrismaClient();
const zone = process.env.SCHOOL_TIME_ZONE || DEFAULT_TIME_ZONE;
const adminId = demoId(1);
const yearId = demoId(101);
const classes = ['示例一班', '示例二班'].map((name, index) => ({
  id: demoId(201 + index),
  name,
  gradeLevel: String(9 + index),
  teacherId: demoId(4 + index),
  parentId: demoId(6 + index),
  firstStudent: demoId(11 + index * 5),
}));
const students = classes.flatMap(({ id, gradeLevel }, i) =>
  Array.from({ length: 5 }, (_, j) => {
    const ordinal = i * 5 + j;
    return { ordinal, studentId: demoId(11 + ordinal), homeroomClassId: id, gradeLevel };
  }),
);

// 学年字段为时间戳。UTC 正午在部分太平洋时区已是次日，此时使用 UTC 零点。
function schoolInstant(day: string) {
  const noon = new Date(day + 'T12:00:00Z');
  return schoolDate(noon, zone) === day ? noon : new Date(day + 'T00:00:00Z');
}

async function accounts(tx: Prisma.TransactionClient) {
  await tx.role.createMany({
    data: Object.values(RoleCode).map((role) => ({
      code: databaseRoles[role],
      name: roleLabels[role],
    })),
    skipDuplicates: true,
  });
  const created = await tx.user.createManyAndReturn({
    data: demoUsers.map(({ id, fullName }) => ({
      id,
      fullName,
      email: 'demo-' + id.slice(-2) + '@example.invalid',
    })),
    select: { id: true },
    skipDuplicates: true,
  });
  // 仅给本次新增的账号赋权，重复执行不会重新授予已撤销的角色。
  if (!created.length) return;
  const roles = await tx.role.findMany({ select: { id: true, code: true } });
  const roleIds = new Map(roles.map(({ id, code }) => [code, id]));
  const newUsers = new Set(created.map(({ id }) => id));
  await tx.userRole.createMany({
    data: demoUsers
      .filter(({ id }) => newUsers.has(id))
      .map(({ id, role }) => ({
        userId: id,
        roleId: roleIds.get(databaseRoles[role])!,
      })),
  });
}

async function homerooms(tx: Prisma.TransactionClient) {
  await tx.class.createMany({
    data: classes.map(({ id, name, gradeLevel }) => ({
      id,
      name,
      gradeLevel,
      classType: 'HOMEROOM',
      academicYearId: yearId,
      createdById: adminId,
    })),
    skipDuplicates: true,
  });
  await tx.homeroomTeacherAssignment.createMany({
    data: classes.map(({ id, teacherId }, index) => ({
      id: demoId(301 + index),
      homeroomClassId: id,
      teacherId,
      activeKey: id,
      createdById: adminId,
    })),
    skipDuplicates: true,
  });
  await tx.studentProfile.createMany({
    data: students.map(({ studentId, ordinal, gradeLevel }) => ({
      userId: studentId,
      studentNumber: 'DEMO-' + (ordinal + 1),
      gradeLevel,
    })),
    skipDuplicates: true,
  });
  await tx.homeroomStudentEnrollment.createMany({
    data: students.map(({ studentId, homeroomClassId, ordinal }) => ({
      id: demoId(401 + ordinal),
      studentId,
      homeroomClassId,
      activeKey: studentId + ':' + yearId,
      createdById: adminId,
    })),
    skipDuplicates: true,
  });
  await tx.parentStudent.createMany({
    data: classes.map(({ parentId, firstStudent }) => ({
      parentId,
      studentId: firstStudent,
      relationship: 'GUARDIAN',
    })),
    skipDuplicates: true,
  });
  await tx.coordinatorScope.createMany({
    data: [{ coordinatorId: demoId(3), scopeId: '9', scopeType: 'GRADE' }],
    skipDuplicates: true,
  });
}

async function seed() {
  const today = schoolDate(new Date(), zone);
  const year = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 9 ? 1 : 0);
  const start = year + '-09-01';
  const end = year + 1 + '-08-31';
  const term = { startDate: schoolInstant(start), endDate: schoolInstant(end) };
  // 放行规则存储 PostgreSQL DATE，保持相同日历日期，不做时区偏移。
  const dates = { startDate: new Date(start), endDate: new Date(end) };
  await prisma.$transaction(
    async (tx) => {
      await accounts(tx);
      await tx.academicYear.upsert({
        where: { id: yearId },
        update: term,
        create: { id: yearId, name: '示例学年', status: 'ACTIVE', isActive: true, ...term },
      });
      await homerooms(tx);
      const examples = classes.map(({ id, firstStudent, teacherId }, index) => ({
        id: demoId(501 + index),
        studentId: firstStudent,
        homeroomClassId: id,
        createdById: teacherId,
        type: 'LONG_TERM' as const,
        ...dates,
        meals: mealOptions.map(({ value }) => value),
        weekdays: [],
      }));
      await tx.takeoutPermission.createMany({ data: examples, skipDuplicates: true });
      await tx.takeoutPermission.updateMany({
        where: { id: { in: examples.map(({ id }) => id) }, status: 'ACTIVE', NOT: dates },
        data: dates,
      });
    },
    { timeout: 30_000 },
  );
  console.log(
    '已准备 ' + demoUsers.length + ' 个虚构账号、' + classes.length + ' 个行政班及外卖示例规则。',
  );
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
