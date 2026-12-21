import { ForbiddenException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  MAX_STUDENTS,
  ROSTER_PAGE_SIZE,
  type RosterStudent,
  type Roster,
  type RosterQuery,
} from 'shared';
import { ACTIVE_STUDENT, CURRENT_HOMEROOM } from '../common/utils/homeroom-scope';
import { schoolDay } from '../common/utils/school-date';
import { enrollmentIn, studentsIn, type Access } from './takeout.access';
import { canManage, permissionFields, studentFields, studentIdentity } from './takeout.projection';
import { rulePreviews } from './takeout.queries';
import type { TakeoutPermissionQueryDto } from './dto/takeout.dto';

type Db = Prisma.TransactionClient;
const studentOrder = [
  { fullName: 'asc' },
  { id: 'asc' },
] satisfies Prisma.UserOrderByWithRelationInput[];
const newestFirst = [
  { createdAt: 'desc' },
  { id: 'desc' },
] satisfies Prisma.TakeoutPermissionOrderByWithRelationInput[];

export async function listStudents(db: Db, access: Access) {
  const writable = new Set(access.writable);
  const students = await db.user.findMany({
    where: studentsIn(access.visible),
    select: {
      ...studentFields(access.visible),
      takeoutPermissionsAsStudent: { where: { status: 'ACTIVE' }, orderBy: newestFirst },
    },
    orderBy: studentOrder,
  });
  return students.map((student) => ({
    ...studentIdentity(student),
    manageable: canManage(student, writable),
    permissions: student.takeoutPermissionsAsStudent.map(permissionFields),
  }));
}

export async function listPermissions(db: Db, access: Access, query: TakeoutPermissionQueryDto) {
  const students = studentsIn(access.visible);
  if (query.studentId && access.visible !== null) {
    const allowed = await db.user.findFirst({
      where: { ...students, id: query.studentId },
      select: { id: true },
    });
    if (!allowed) throw new ForbiddenException('权限不足');
  }
  const rows = await db.takeoutPermission.findMany({
    where: {
      studentId: query.studentId,
      status: query.status,
      student: { is: students },
    },
    include: {
      createdBy: { select: { fullName: true } },
      revokedBy: { select: { fullName: true } },
    },
    orderBy: newestFirst,
  });
  return rows.map((row) => ({
    ...permissionFields(row),
    createdByName: row.createdBy.fullName,
    revokedByName: row.revokedBy?.fullName ?? null,
  }));
}

async function classOptions(db: Db, visible: Access['visible']) {
  const [classes, unassigned] = await Promise.all([
    db.class.findMany({
      where: {
        ...CURRENT_HOMEROOM,
        ...(visible === null ? {} : { id: { in: visible } }),
        homeroomStudentEnrollments: {
          some: { activeKey: { not: null }, student: { is: ACTIVE_STUDENT } },
        },
      },
      select: { id: true, name: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    }),
    visible === null &&
      db.user.findFirst({
        where: { ...ACTIVE_STUDENT, homeroomStudentEnrollments: { none: enrollmentIn(null) } },
        select: { id: true },
      }),
  ]);
  if (unassigned) classes.push({ id: 'unassigned', name: '未分班' });
  return classes;
}

function scopeForFilter(visible: Access['visible'], homeroom?: string) {
  if (!homeroom || homeroom === 'unassigned') return visible;
  return visible === null || visible.includes(homeroom) ? [homeroom] : [];
}

function filters(query: RosterQuery, visible: Access['visible']): Prisma.UserWhereInput {
  const where = studentsIn(visible);
  if (query.homeroom === 'unassigned') {
    if (visible !== null) return { id: { in: [] } };
    return {
      ...where,
      ...nameFilter(query.search),
      homeroomStudentEnrollments: { none: enrollmentIn(null) },
    };
  }
  return { ...where, ...nameFilter(query.search) };
}

function nameFilter(search?: string): Prisma.UserWhereInput {
  if (!search) return {};
  // PostgreSQL ILIKE 中的通配符按姓名原文搜索。
  const term = { contains: search.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
  return { OR: [{ fullName: term }, { aliasName: term }, { preferredName: term }] };
}

export async function loadRoster(db: Db, access: Access, query: RosterQuery): Promise<Roster> {
  const visible = scopeForFilter(access.visible, query.homeroom);
  const where = filters(query, visible);
  const writable = new Set(access.writable);
  const [total, classes] = await Promise.all([
    db.user.count({ where }),
    classOptions(db, access.visible),
  ]);
  const page = Math.min(query.page ?? 1, Math.max(1, Math.ceil(total / ROSTER_PAGE_SIZE)));
  const rows = await db.user.findMany({
    where,
    orderBy: studentOrder,
    skip: (page - 1) * ROSTER_PAGE_SIZE,
    take: ROSTER_PAGE_SIZE,
    select: studentFields(visible),
  });
  const students: RosterStudent[] = rows.map((student) => ({
    ...studentIdentity(student),
    homeroomClassId: student.homeroomStudentEnrollments[0]?.homeroomClass.id ?? null,
    manageable: canManage(student, writable),
    activeCount: 0,
    revokedCount: 0,
    permissions: [],
  }));
  const byId = new Map(students.map((student) => [student.studentId, student]));
  for (const row of await rulePreviews(db, [...byId.keys()])) {
    const student = byId.get(row.studentId)!;
    student.activeCount = row.activeCount;
    student.revokedCount = row.revokedCount;
    if (row.id !== null) {
      student.permissions.push({ ...permissionFields(row), createdByName: row.createdByName });
    }
  }
  const targets = await selectionTargets(db, access, query, rows, total);
  return { ...schoolDay(), page, total, classes, students, canManage: writable.size > 0, targets };
}

async function selectionTargets(
  db: Db,
  access: Access,
  query: RosterQuery,
  pageRows: Parameters<typeof studentIdentity>[0][],
  total: number,
) {
  if (!access.writable.length || query.homeroom === 'unassigned') return [];
  const writable = new Set(access.writable);
  if (total <= ROSTER_PAGE_SIZE)
    return pageRows.filter((row) => canManage(row, writable)).map(studentIdentity);
  if (total > MAX_STUDENTS && access.visible?.every((id) => writable.has(id))) return null;
  const ids = scopeForFilter(access.writable, query.homeroom);
  const rows = await db.user.findMany({
    where: filters(query, ids),
    select: studentFields(ids),
    orderBy: studentOrder,
    take: MAX_STUDENTS + 1,
  });
  return rows.length > MAX_STUDENTS ? null : rows.map(studentIdentity);
}
