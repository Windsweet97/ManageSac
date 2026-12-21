import { RoleCode } from '../enums';

export interface JwtPayload {
  sub: string;
  email: string;
  role: RoleCode;
  tokenVersion: number;
  mustChangePassword: boolean;
  iat?: number;
  exp?: number;
}

export interface DemoIdentity {
  id: string;
  fullName: string;
  role: RoleCode;
}
