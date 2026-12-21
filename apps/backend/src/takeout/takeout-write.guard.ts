import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import { TakeoutService, type WriteAction } from './takeout.service';

// 不依赖压缩后的方法名。遗漏动作声明的写路由默认拒绝。
export const TakeoutWrite = Reflector.createDecorator<WriteAction>();

@Injectable()
export class TakeoutWriteGuard implements CanActivate {
  constructor(
    @Inject(TakeoutService) private readonly service: TakeoutService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (req.method === 'GET' || req.method === 'HEAD') return true;
    const action = this.reflector.get(TakeoutWrite, context.getHandler());
    if (!action) throw new ForbiddenException('权限不足');
    await this.service.authorizeWrite(
      action,
      req.body,
      req.params.id,
      req.user.id,
      req.user.role,
      req.headers['idempotency-key'] as string,
    );
    return true;
  }
}
