import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RoleCode } from 'shared';
import { describe, expect, it, vi } from 'vitest';
import { RolesGuard } from './roles.guard';
import { TAKEOUT_READ_ROLES } from '../../takeout/takeout.service';

describe('外卖角色矩阵', () => {
  it.each(Object.values(RoleCode))('%s 仅可使用显式授权的入口', (role) => {
    const context = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
    } as unknown as ExecutionContext;
    for (const allowed of [undefined, TAKEOUT_READ_ROLES, [RoleCode.SecurityGuard]]) {
      const guard = new RolesGuard({
        getAllAndOverride: vi.fn().mockReturnValue(allowed),
      } as unknown as Reflector);
      if (allowed ? allowed.includes(role) : role !== RoleCode.SecurityGuard)
        expect(guard.canActivate(context)).toBe(true);
      else expect(() => guard.canActivate(context)).toThrow('权限不足');
    }
  });
});
