import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { MAX_STUDENTS, RoleCode } from 'shared';
import { canAssumeRole } from '../auth/identity';
import {
  ACTIVE_STUDENT,
  coordinatorClasses,
  CURRENT_HOMEROOM,
  teacherClasses,
  teacherEnrollment,
} from '../common/utils/homeroom-scope';

type Db = Prisma.TransactionClient;
export const TAKEOUT_READ_ROLES = [
  RoleCode.Admin,
  RoleCode.Principal,
  RoleCode.Coordinator,
  RoleCode.Teacher,
];

export interface Access {
  // null 为全校，空数组为无范围。只传递班级编号，不在应用内枚举全部学生。
  visible: string[] | null;
  writable: string[];
}

export async function checkActor(db: Db, id: string, role: RoleCode, allowed: RoleCode[]) {
  if (!allowed.includes(role)) throw new ForbiddenException('权限不足');
  const roles = await db.role.findMany({
    where: {
      userRoles: {
        some: {
          userId: id,
          user: { is: { deletedAt: null, status: 'ACTIVE', mustChangePassword: false } },
        },
      },
    },
    select: { code: true },
  });
  const codes = new Set(roles.map(({ code }) => code));
  if (!canAssumeRole(codes, role)) throw new ForbiddenException('权限不足');
  return codes;
}

export async function readAccess(db: Db, actorId: string, role: RoleCode): Promise<Access> {
  const codes = await checkActor(db, actorId, role, TAKEOUT_READ_ROLES);
  const writable = codes.has('TEACHER') ? await teacherClasses(db, actorId) : [];
  if (role === RoleCode.Teacher) return { visible: writable, writable };
  if (role === RoleCode.Coordinator) {
    const visible = await coordinatorClasses(db, actorId);
    const grades = new Set(visible);
    return { visible, writable: writable.filter((id) => grades.has(id)) };
  }
  return { visible: null, writable };
}

export function enrollmentIn(
  classIds: Access['visible'],
): Prisma.HomeroomStudentEnrollmentWhereInput {
  return {
    activeKey: { not: null },
    homeroomClass: { is: CURRENT_HOMEROOM },
    ...(classIds === null ? {} : { homeroomClassId: { in: classIds } }),
  };
}

export function studentsIn(classIds: Access['visible']): Prisma.UserWhereInput {
  return classIds === null
    ? ACTIVE_STUDENT
    : { ...ACTIVE_STUDENT, homeroomStudentEnrollments: { some: enrollmentIn(classIds) } };
}

export async function writeScope(db: Db, actorId: string, role: RoleCode) {
  const codes = await checkActor(db, actorId, role, TAKEOUT_READ_ROLES);
  if (!codes.has('TEACHER')) throw new ForbiddenException('权限不足');
  const where = teacherEnrollment(actorId);
  if (role === RoleCode.Coordinator) {
    where.homeroomClassId = { in: await coordinatorClasses(db, actorId) };
  }
  return where;
}

export function requireGuard(db: Db, actorId: string, role: RoleCode) {
  return checkActor(db, actorId, role, [RoleCode.SecurityGuard]);
}

export async function managedEnrollments(
  db: Db,
  studentIds: string[],
  scope: Prisma.HomeroomStudentEnrollmentWhereInput,
) {
  if (
    !Array.isArray(studentIds) ||
    !studentIds.length ||
    studentIds.length > MAX_STUDENTS ||
    studentIds.some((id) => typeof id !== 'string') ||
    new Set(studentIds).size !== studentIds.length
  )
    throw new BadRequestException('请选择 1 至 300 名不重复的学生');

  const rows = await db.homeroomStudentEnrollment.findMany({
    where: {
      ...scope,
      studentId: { in: studentIds },
      student: { is: ACTIVE_STUDENT },
    },
    select: { studentId: true, homeroomClassId: true },
    orderBy: [{ effectiveFrom: 'asc' }, { id: 'asc' }],
  });
  // 一次建立索引，保留每名学生最近的有效在班关系。
  const classes = new Map(rows.map((row) => [row.studentId, row.homeroomClassId]));
  if (classes.size !== studentIds.length) throw new ForbiddenException('权限不足');
  return classes;
}

export async function managedPermission(
  db: Db,
  id: string,
  scope: Prisma.HomeroomStudentEnrollmentWhereInput,
) {
  const row = await db.takeoutPermission.findFirst({
    where: {
      id,
      student: {
        is: {
          ...ACTIVE_STUDENT,
          homeroomStudentEnrollments: { some: scope },
        },
      },
    },
  });
  if (!row) throw new ForbiddenException('权限不足');
  return row;
}
