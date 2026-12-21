import type { Prisma } from '@prisma/client';
import { databaseRoles, type RoleCode } from 'shared';

// 登录和令牌校验只读取身份字段，避免载入完整角色、姓名和关联资料。
export const authFields = {
  id: true,
  email: true,
  status: true,
  mustChangePassword: true,
  tokenVersion: true,
  roles: { select: { role: { select: { code: true } } } },
} satisfies Prisma.UserSelect;

export function canAssumeRole(codes: ReadonlySet<string>, role: RoleCode) {
  return codes.has(databaseRoles[role]) && (!codes.has('SECURITY_GUARD') || codes.size === 1);
}

export function roleCodes(user: Prisma.UserGetPayload<{ select: typeof authFields }>) {
  return new Set(user.roles.map(({ role }) => role.code));
}
