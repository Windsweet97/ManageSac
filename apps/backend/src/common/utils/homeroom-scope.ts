import type { Prisma } from '@prisma/client';

type ScopeClient = Pick<
  Prisma.TransactionClient,
  'class' | 'coordinatorScope' | 'homeroomTeacherAssignment'
>;

export const ACTIVE_STUDENT = {
  deletedAt: null,
  status: 'ACTIVE',
  roles: { some: { role: { code: 'STUDENT' } } },
} satisfies Prisma.UserWhereInput;

export const CURRENT_HOMEROOM = {
  classType: 'HOMEROOM',
  archivedAt: null,
  deletedAt: null,
} satisfies Prisma.ClassWhereInput;

export function teacherEnrollment(teacherId: string): Prisma.HomeroomStudentEnrollmentWhereInput {
  return {
    activeKey: { not: null },
    homeroomClass: {
      is: {
        ...CURRENT_HOMEROOM,
        homeroomTeacherAssignments: { some: { teacherId, activeKey: { not: null } } },
      },
    },
  };
}

export async function teacherClasses(client: ScopeClient, teacherId: string) {
  const rows = await client.homeroomTeacherAssignment.findMany({
    where: { teacherId, activeKey: { not: null }, homeroomClass: { is: CURRENT_HOMEROOM } },
    select: { homeroomClassId: true },
  });
  return rows.map((row) => row.homeroomClassId);
}

function normalizeGrade(value: string | null) {
  return (value ?? '')
    .toLowerCase()
    .replace(/[^0-9a-z]/g, '')
    .replace(/^grade/, '');
}

export async function coordinatorClasses(client: ScopeClient, coordinatorId: string) {
  const scopes = await client.coordinatorScope.findMany({
    where: { coordinatorId, scopeType: 'GRADE' },
    select: { scopeId: true },
  });
  const grades = new Set(scopes.map(({ scopeId }) => normalizeGrade(scopeId)).filter(Boolean));
  if (!grades.size) return [];
  const classes = await client.class.findMany({
    where: { ...CURRENT_HOMEROOM, gradeLevel: { not: null } },
    select: { id: true, gradeLevel: true },
  });
  return classes
    .filter(({ gradeLevel }) => grades.has(normalizeGrade(gradeLevel)))
    .map(({ id }) => id);
}

async function enrolledIds(client: Prisma.TransactionClient, classes: string[]) {
  if (!classes.length) return [];
  const rows = await client.homeroomStudentEnrollment.findMany({
    where: {
      homeroomClassId: { in: classes },
      activeKey: { not: null },
      student: { is: ACTIVE_STUDENT },
    },
    select: { studentId: true },
    distinct: ['studentId'],
  });
  return rows.map((row) => row.studentId);
}
export async function resolveHomeroomTeacherStudentIds(
  client: Prisma.TransactionClient,
  id: string,
) {
  return enrolledIds(client, await teacherClasses(client, id));
}
export async function resolveHomeroomCoordinatorStudentIds(
  client: Prisma.TransactionClient,
  id: string,
) {
  return enrolledIds(client, await coordinatorClasses(client, id));
}
