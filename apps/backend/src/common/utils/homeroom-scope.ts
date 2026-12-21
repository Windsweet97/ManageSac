import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

type HomeroomScopeClient =
  | Pick<
      PrismaService,
      'coordinatorScope' | 'class' | 'homeroomTeacherAssignment' | 'homeroomStudentEnrollment'
    >
  | Pick<
      Prisma.TransactionClient,
      'coordinatorScope' | 'class' | 'homeroomTeacherAssignment' | 'homeroomStudentEnrollment'
    >;

function normalizeGrade(value: string | null | undefined) {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^0-9a-z]/g, '')
    .replace(/^grade/, '');
}

async function activeStudentIds(client: HomeroomScopeClient, homeroomClassIds: string[]) {
  if (!homeroomClassIds.length) return [];
  const rows = await client.homeroomStudentEnrollment.findMany({
    where: {
      homeroomClassId: { in: homeroomClassIds },
      activeKey: { not: null },
      student: {
        is: {
          deletedAt: null,
          status: 'ACTIVE',
          roles: { some: { role: { code: 'STUDENT' } } },
        },
      },
    },
    select: { studentId: true },
    distinct: ['studentId'],
  });
  return rows.map((row) => row.studentId);
}

export async function resolveHomeroomTeacherStudentIds(
  client: HomeroomScopeClient,
  teacherId: string,
) {
  const assignments = await client.homeroomTeacherAssignment.findMany({
    where: {
      teacherId,
      activeKey: { not: null },
      homeroomClass: { is: { classType: 'HOMEROOM', deletedAt: null, archivedAt: null } },
    },
    select: { homeroomClassId: true },
    distinct: ['homeroomClassId'],
  });
  return activeStudentIds(
    client,
    assignments.map((row) => row.homeroomClassId),
  );
}

export async function resolveHomeroomCoordinatorStudentIds(
  client: HomeroomScopeClient,
  coordinatorId: string,
) {
  const scopes = await client.coordinatorScope.findMany({
    where: { coordinatorId, scopeType: 'GRADE' },
    select: { scopeId: true },
  });
  const gradeTokens = new Set(scopes.map((scope) => normalizeGrade(scope.scopeId)).filter(Boolean));
  if (!gradeTokens.size) return [];
  const homerooms = await client.class.findMany({
    where: { classType: 'HOMEROOM', deletedAt: null, archivedAt: null, gradeLevel: { not: null } },
    select: { id: true, gradeLevel: true },
  });
  return activeStudentIds(
    client,
    homerooms.filter((row) => gradeTokens.has(normalizeGrade(row.gradeLevel))).map((row) => row.id),
  );
}
