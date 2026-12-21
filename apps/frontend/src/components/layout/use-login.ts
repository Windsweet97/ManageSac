'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { RoleCode } from 'shared';
import { useAuthStore, type LoginResult } from '@/store/auth';
import { api } from '@/lib/api';

export function useLogin() {
  const router = useRouter();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function login(selector: { userId: string } | { role: RoleCode }) {
    if (pending.current) return;
    const token = useAuthStore.getState().accessToken;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<LoginResult>('/auth/dev-login', selector);
      // 登录响应延迟期间若原会话已退出，应尊重退出操作。
      if (token !== useAuthStore.getState().accessToken) return;
      useAuthStore.getState().signIn(data);
      router.replace(data.user.role === 'SecurityGuard' ? '/takeout/gate' : '/workspace');
    } catch {
      setError('登录失败，请确认本地服务已启动且已导入种子数据。');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return { login, busy, error };
}
