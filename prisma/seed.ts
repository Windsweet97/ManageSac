import { PrismaClient } from '@prisma/client';
import { databaseRoles, demoId, demoUsers, RoleCode, roleLabels } from '../packages/shared/src';
import { schoolDateKey } from '../apps/backend/src/common/utils/school-date';

const prisma = new PrismaClient();

async function seed() {
  const today = schoolDateKey();
  const year = Number(today.slice(0, 4)) - (Number(today.slice(5, 7)) < 9 ? 1 : 0);
  const yearId = demoId(101);
  const startDate = new Date(Date.UTC(year, 8, 1, 12));
  const endDate = new Date(Date.UTC(year + 1, 7, 31, 12));
  await prisma.$transaction(
    async (tx) => {
      for (const role of Object.values(RoleCode)) {
        await tx.role.upsert({
          where: { code: databaseRoles[role] },
          update: {},
          create: { code: databaseRoles[role], name: roleLabels[role] },
        });
      }
      for (const user of demoUsers) {
        await tx.user.upsert({
          where: { id: user.id },
          update: {},
          create: {
            id: user.id,
            fullName: user.fullName,
            email: 'demo-' + user.id.slice(-2) + '@example.invalid',
            roles: { create: { role: { connect: { code: databaseRoles[user.role] } } } },
          },
        });
      }
      await tx.academicYear.upsert({
        where: { id: yearId },
        update: { startDate, endDate },
        create: {
          id: yearId,
          name: '示例学年',
          startDate,
          endDate,
          status: 'ACTIVE',
          isActive: true,
        },
      });
      for (const index of [0, 1]) {
        const classId = demoId(201 + index);
        const gradeLevel = String(9 + index);
        await tx.class.upsert({
          where: { id: classId },
          update: {},
          create: {
            id: classId,
            name: index === 0 ? '示例一班' : '示例二班',
            gradeLevel,
            classType: 'HOMEROOM',
            academicYearId: yearId,
            createdById: demoId(1),
          },
        });
        await tx.homeroomTeacherAssignment.upsert({
          where: { id: demoId(301 + index) },
          update: {},
          create: {
            id: demoId(301 + index),
            homeroomClassId: classId,
            teacherId: demoId(4 + index),
            activeKey: classId,
            createdById: demoId(1),
          },
        });
        for (let position = 0; position < 5; position++) {
          const ordinal = 5 * index + position;
          const studentId = demoId(11 + ordinal);
          await tx.studentProfile.upsert({
            where: { userId: studentId },
            update: {},
            create: {
              userId: studentId,
              studentNumber: 'DEMO-' + (ordinal + 1),
              gradeLevel,
            },
          });
          await tx.homeroomStudentEnrollment.upsert({
            where: { id: demoId(401 + ordinal) },
            update: {},
            create: {
              id: demoId(401 + ordinal),
              studentId,
              homeroomClassId: classId,
              activeKey: studentId + ':' + yearId,
              createdById: demoId(1),
            },
          });
          if (position === 0) {
            const parentId = demoId(6 + index);
            await tx.parentStudent.upsert({
              where: { parentId_studentId: { parentId, studentId } },
              update: {},
              create: { parentId, studentId, relationship: 'GUARDIAN' },
            });
            await tx.takeoutPermission.upsert({
              where: { id: demoId(501 + index) },
              update: { startDate, endDate },
              create: {
                id: demoId(501 + index),
                studentId,
                homeroomClassId: classId,
                createdById: demoId(4 + index),
                type: 'LONG_TERM',
                startDate,
                endDate,
                meals: ['BREAKFAST', 'LUNCH', 'DINNER'],
                weekdays: [],
              },
            });
          }
        }
      }
      const scope = { coordinatorId: demoId(3), scopeId: '9', scopeType: 'GRADE' as const };
      await tx.coordinatorScope.upsert({
        where: { coordinatorId_scopeType_scopeId: scope },
        update: {},
        create: scope,
      });
    },
    { timeout: 30000 },
  );
  console.log('已准备 19 个虚构账号、2 个行政班及外卖示例规则。');
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
