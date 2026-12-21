import { afterEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from './auth';

const login = {
  user: { id: 'A', email: 'example@example.invalid', role: 'Admin' as const },
  accessToken: 'example-token',
  expiresIn: 3600,
};

afterEach(() => {
  vi.restoreAllMocks();
  useAuthStore.getState().clear();
  vi.useRealTimers();
});

describe('标签页会话', () => {
  it('刷新后恢复身份，过期重新登录', () => {
    vi.useFakeTimers();
    useAuthStore.getState().signIn(login);
    useAuthStore.setState({ ready: false, user: null });
    useAuthStore.getState().restore();
    expect(useAuthStore.getState().user).toEqual(login.user);
    vi.advanceTimersByTime(3600_000);
    useAuthStore.setState({ ready: false });
    useAuthStore.getState().restore();
    expect(useAuthStore.getState().user).toBeNull();
  });
  it.each([
    '{',
    JSON.stringify({
      ...login,
      user: { ...login.user, fullName: {} },
      expiresAt: Date.now() + 10000,
    }),
    JSON.stringify({
      ...login,
      user: { ...login.user, isHomeroomTeacher: 'false' },
      expiresAt: Date.now() + 10000,
    }),
    JSON.stringify({
      ...login,
      user: { ...login.user, role: 'fake' },
      expiresAt: Date.now() + 10000,
    }),
  ])('损坏或不支持的身份回到未登录状态', (value) => {
    sessionStorage.setItem('module-demo-session', value);
    useAuthStore.setState({ ready: false });
    useAuthStore.getState().restore();
    expect(useAuthStore.getState()).toMatchObject({ ready: true, user: null, accessToken: null });
  });
  it('存储被禁用时可以登录和退出', () => {
    for (const method of ['getItem', 'setItem', 'removeItem'] as const)
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error('blocked');
      });
    useAuthStore.setState({ ready: false });
    useAuthStore.getState().restore();
    useAuthStore.getState().signIn(login);
    expect(useAuthStore.getState().user).toEqual(login.user);
    useAuthStore.getState().clear();
    expect(useAuthStore.getState().accessToken).toBeNull();
  });
});
