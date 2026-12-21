import type { Prisma, TakeoutPermission } from '@prisma/client';
import type { StudentIdentity } from 'shared';
import { enrollmentIn, type Access } from './takeout.access';

export function studentFields(visible: Access['visible']) {
  return {
    id: true,
    fullName: true,
    preferredName: true,
    aliasName: true,
    homeroomStudentEnrollments: {
      where: enrollmentIn(visible),
      orderBy: [{ effectiveFrom: 'desc' }, { id: 'desc' }],
      take: 1,
      select: { homeroomClass: { select: { id: true, name: true } } },
    },
  } satisfies Prisma.UserSelect;
}

type StudentRow = Prisma.UserGetPayload<{ select: ReturnType<typeof studentFields> }>;

export type StudentName = Pick<StudentRow, 'fullName' | 'preferredName' | 'aliasName'>;

export function displayName(student: StudentName) {
  const preferred = student.preferredName?.trim();
  const alias = student.aliasName?.trim();
  if (preferred && alias && preferred !== alias) return preferred + '（' + alias + '）';
  return preferred || alias || student.fullName;
}

export function studentIdentity(student: StudentRow): StudentIdentity {
  return {
    studentId: student.id,
    studentName: displayName(student),
    homeroomClassName: student.homeroomStudentEnrollments[0]?.homeroomClass.name ?? null,
  };
}

export function canManage(student: StudentRow, writable: Set<string>) {
  const current = student.homeroomStudentEnrollments[0];
  return Boolean(current && writable.has(current.homeroomClass.id));
}

export type PermissionRow = Omit<TakeoutPermission, 'homeroomClassId' | 'updatedAt'>;

export function permissionFields(row: PermissionRow) {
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
    createdAt: row.createdAt.toISOString(),
    revokedById: row.revokedById,
    revokedAt: row.revokedAt?.toISOString() ?? null,
  };
}
