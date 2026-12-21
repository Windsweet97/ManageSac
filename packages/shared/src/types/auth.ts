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

// 开发登录与标签页会话使用同一 JSON 契约。
export type Role = `${RoleCode}`;
export interface SessionUser {
  id: string;
  email: string;
  role: Role;
  fullName?: string;
  isHomeroomTeacher?: boolean;
}
export interface LoginResult {
  accessToken: string;
  user: SessionUser;
  expiresIn: number;
}
