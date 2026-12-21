import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import { TakeoutService } from './takeout.service';

@Injectable()
export class TakeoutWriteGuard implements CanActivate {
  constructor(@Inject(TakeoutService) private readonly service: TakeoutService) {}
  async canActivate(context: ExecutionContext) {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (req.method !== 'POST') return true;
    await this.service.authorizeWrite(
      context.getHandler().name,
      req.body,
      req.params.id,
      req.user.id,
      req.user.role,
      req.headers['idempotency-key'] as string,
    );
    return true;
  }
}
