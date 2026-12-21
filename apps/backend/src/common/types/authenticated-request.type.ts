import type { Request } from 'express';
import { RoleCode } from 'shared';

export type AuthenticatedRequest = Request & {
  requestId: string;
  user: { id: string; email: string; role: RoleCode; mustChangePassword: boolean };
};
