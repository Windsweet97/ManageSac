import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { RoleCode } from 'shared';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleCode[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const { user } = context.switchToHttp().getRequest<{ user: { role: RoleCode } }>();
    if (!requiredRoles || requiredRoles.length === 0) {
      if (user?.role === RoleCode.SecurityGuard) throw new ForbiddenException('权限不足');
      return true;
    }

    if (!requiredRoles.includes(user?.role)) {
      throw new ForbiddenException('权限不足');
    }
    return true;
  }
}
