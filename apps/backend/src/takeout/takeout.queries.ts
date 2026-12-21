import { Prisma, type TakeoutMeal } from '@prisma/client';
import { RULE_PREVIEW_SIZE, weekdayAt, type Overview } from 'shared';
import type { Access } from './takeout.access';
import type { PermissionRow, StudentName } from './takeout.projection';
import { parseTakeoutDate } from './takeout.rules';

type Db = Prisma.TransactionClient;
type Count = Overview['meals'][number];

interface DailyRow extends StudentName {
  studentId: string;
  homeroomClassName: string | null;
  pickupId: string | null;
  confirmedAt: Date | null;
  confirmedByName: string | null;
}

// 高频查询使用 PostgreSQL。所有动态值由 Prisma 绑定，日期按 DATE 传递。
// r 为学生记录，u 为有效的学生账号。角色码唯一，先取其编号，避免按学生重复扫描角色表。
const activeStudent = Prisma.sql`
  JOIN users u ON u.id = r."studentId" AND u."deletedAt" IS NULL AND u.status = 'ACTIVE'
  JOIN user_roles ur ON ur."userId" = u.id
    AND ur."roleId" = (SELECT id FROM roles WHERE code = 'STUDENT')
`;

function validRule(day: string, meal?: TakeoutMeal) {
  const weekday = weekdayAt(parseTakeoutDate(day));
  const mealFilter = meal ? Prisma.sql`AND ${meal}::"TakeoutMeal" = ANY(r.meals)` : Prisma.empty;
  return Prisma.sql`
    r.status = 'ACTIVE' AND r."startDate" <= ${day}::date AND r."endDate" >= ${day}::date
    AND (r.type <> 'WEEKLY' OR ${weekday}::"Weekday" = ANY(r.weekdays))
    ${mealFilter}
  `;
}

export async function firstPermission(db: Db, studentId: string, day: string, meal: TakeoutMeal) {
  const [rule] = await db.$queryRaw<{ id: string }[]>`
    SELECT r.id FROM takeout_permissions r ${activeStudent}
    WHERE r."studentId" = ${studentId} AND ${validRule(day, meal)}
    ORDER BY r."createdAt", r.id LIMIT 1
  `;
  return rule;
}

// 重叠规则按学生和餐次去重。完整外连接保留放行规则撤销前已经确认的领取。
function dailyEntries(day: string, meal?: TakeoutMeal) {
  const mealColumn = meal ? Prisma.sql`${meal}::"TakeoutMeal"` : Prisma.sql`unnest(r.meals)`;
  const pickupFilter = meal ? Prisma.sql`AND meal = ${meal}::"TakeoutMeal"` : Prisma.empty;
  return Prisma.sql`
    WITH allowed AS (
      SELECT DISTINCT r."studentId", ${mealColumn} AS meal
      FROM takeout_permissions r WHERE ${validRule(day, meal)}
    ), picked AS (
      SELECT id, "studentId", meal, "confirmedAt", "confirmedById"
      FROM takeout_pickups
      WHERE "pickupDate" = ${day}::date AND status = 'CONFIRMED' ${pickupFilter}
    ), entries AS (
      SELECT "studentId", meal, picked.id, picked."confirmedAt", picked."confirmedById"
      FROM allowed FULL OUTER JOIN picked USING ("studentId", meal)
    )
  `;
}

// 全校可看未分班，受限角色必须有范围内的当前行政班。与名单页取相同的最新在班关系。
function homeroomJoin(visible: Access['visible']) {
  const join = visible === null ? Prisma.sql`LEFT JOIN` : Prisma.sql`JOIN`;
  const filter =
    visible === null ? Prisma.empty : Prisma.sql`AND c.id IN (${Prisma.join(visible)})`;
  return Prisma.sql`
    ${join} (
      SELECT DISTINCT ON (e."studentId") e."studentId", c.name
      FROM homeroom_student_enrollments e JOIN classes c ON c.id = e."homeroomClassId"
      WHERE e."activeKey" IS NOT NULL AND c."classType" = 'HOMEROOM'
        AND c."archivedAt" IS NULL AND c."deletedAt" IS NULL ${filter}
      ORDER BY e."studentId", e."effectiveFrom" DESC, e.id DESC
    ) room ON room."studentId" = u.id
  `;
}

export async function countMeals(db: Db, visible: Access['visible'], day: string) {
  if (visible?.length === 0) return [];
  return db.$queryRaw<Count[]>`
    ${dailyEntries(day)}
    SELECT r.meal::text, count(*) FILTER (WHERE r.id IS NULL)::int AS pending,
      count(r.id)::int AS confirmed
    FROM entries r ${activeStudent} ${visible === null ? Prisma.empty : homeroomJoin(visible)}
    GROUP BY r.meal
  `;
}

export async function pickupRows(
  db: Db,
  visible: Access['visible'],
  day: string,
  meal: TakeoutMeal,
) {
  if (visible?.length === 0) return [];
  return db.$queryRaw<DailyRow[]>`
    ${dailyEntries(day, meal)}
    SELECT u.id AS "studentId", u."fullName", u."preferredName", u."aliasName",
      room.name AS "homeroomClassName", r.id AS "pickupId", r."confirmedAt",
      g."fullName" AS "confirmedByName"
    FROM entries r ${activeStudent} ${homeroomJoin(visible)}
    LEFT JOIN users g ON g.id = r."confirmedById"
    ORDER BY r."confirmedAt" DESC NULLS LAST, r.id DESC, u."fullName", u.id
  `;
}

type PreviewRow = {
  studentId: string;
  activeCount: number;
  revokedCount: number;
} & ((PermissionRow & { createdByName: string }) | { id: null });

// Prisma 5 的嵌套 take 会把各学生的全部历史规则传回查询引擎，再按人截断。
// 只统计已授权页面内的编号。LATERAL 限制每人明细条数，左连接保留仅有撤销历史的学生。
export async function rulePreviews(db: Db, studentIds: string[]) {
  if (studentIds.length === 0) return [];
  return db.$queryRaw<PreviewRow[]>`
    WITH counts AS (
      SELECT "studentId", count(*) FILTER (WHERE status = 'ACTIVE')::int AS "activeCount",
        count(*) FILTER (WHERE status = 'REVOKED')::int AS "revokedCount"
      FROM takeout_permissions
      WHERE "studentId" IN (${Prisma.join(studentIds)})
      GROUP BY "studentId"
    )
    SELECT c.*, p.id, p.type, p."startDate", p."endDate", p.meals::text[], p.weekdays::text[],
      p.status, p.note, p."createdById", p."createdAt", p."revokedById", p."revokedAt",
      u."fullName" AS "createdByName"
    FROM counts c
    LEFT JOIN LATERAL (
      SELECT * FROM takeout_permissions
      WHERE "studentId" = c."studentId" AND status = 'ACTIVE'
      ORDER BY "createdAt" DESC, id DESC LIMIT ${RULE_PREVIEW_SIZE}
    ) p ON true
    LEFT JOIN users u ON u.id = p."createdById"
    ORDER BY c."studentId", p."createdAt" DESC, p.id DESC
  `;
}
