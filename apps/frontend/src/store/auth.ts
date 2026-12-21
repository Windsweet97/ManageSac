'use client';
import { create } from 'zustand';
import { RoleCode, type LoginResult, type SessionUser } from 'shared';
export type { LoginResult, SessionUser, Role } from 'shared';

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
  restore: () => void;
  signIn: (result: LoginResult) => void;
  clear: () => void;
}

function validSession(session: Session | null): session is Session {
  const user = session?.user;
  return (
    !!session &&
    !!user &&
    typeof user.id === 'string' &&
    !!user.id &&
    typeof user.email === 'string' &&
    (user.fullName === undefined || typeof user.fullName === 'string') &&
    (user.isHomeroomTeacher === undefined || typeof user.isHomeroomTeacher === 'boolean') &&
    Object.values(RoleCode).some((role) => role === session.user.role) &&
    typeof session.accessToken === 'string' &&
    !!session.accessToken &&
    Number.isFinite(session.expiresAt) &&
    session.expiresAt > Date.now()
  );
}

function persist(session: Session | null) {
  try {
    if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
    else sessionStorage.removeItem(sessionKey);
  } catch {
    // 浏览器禁用存储时，身份只在当前页面生命周期内有效。
  }
}

const empty = { user: null, accessToken: null, expiresAt: 0 };

export const useAuthStore = create<AuthStore>((set, get) => ({
  ...empty,
  ready: false,
  restore() {
    if (get().ready) return;
    try {
      const stored = sessionStorage.getItem(sessionKey);
      const session: Session | null = stored ? JSON.parse(stored) : null;
      if (validSession(session)) {
        const { user, accessToken, expiresAt } = session;
        set({ user, accessToken, expiresAt, ready: true });
        return;
      }
    } catch {
      // 损坏或失效的会话需要重新登录。
    }
    get().clear();
  },
  signIn({ user, accessToken, expiresIn }) {
    const session = { user, accessToken, expiresAt: Date.now() + expiresIn * 1000 };
    persist(session);
    set({ ...session, ready: true });
  },
  clear() {
    persist(null);
    set({ ...empty, ready: true });
  },
}));
