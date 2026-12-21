'use client';
import { create } from 'zustand';
import type { RoleCode } from 'shared';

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
interface Session {
  user: SessionUser;
  accessToken: string;
  expiresAt: number;
}
const sessionKey = 'module-demo-session';

interface AuthStore {
  user: SessionUser | null;
  accessToken: string | null;
  expiresAt: number;
  ready: boolean;
  isAuthenticated: boolean;
  restore: () => void;
  signIn: (result: LoginResult) => void;
  clear: () => void;
}
const empty = { user: null, accessToken: null, expiresAt: 0, isAuthenticated: false };

export const useAuthStore = create<AuthStore>((set, get) => ({
  ...empty,
  ready: false,
  restore() {
    if (get().ready) return;
    try {
      const stored = sessionStorage.getItem(sessionKey);
      const session: Session | null = stored ? JSON.parse(stored) : null;
      if (session?.user?.id && session.accessToken && session.expiresAt > Date.now()) {
        set({ ...session, isAuthenticated: true, ready: true });
        return;
      }
    } catch {
      /* 失效的本地会话重新登录。 */
    }
    get().clear();
  },
  signIn({ user, accessToken, expiresIn }) {
    const session = { user, accessToken, expiresAt: Date.now() + expiresIn * 1000 };
    sessionStorage.setItem(sessionKey, JSON.stringify(session));
    set({ ...session, isAuthenticated: true, ready: true });
  },
  clear() {
    sessionStorage.removeItem(sessionKey);
    set({ ...empty, ready: true });
  },
}));
