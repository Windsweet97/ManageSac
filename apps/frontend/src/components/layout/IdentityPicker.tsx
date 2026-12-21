'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { databaseRoles, demoUsers, RoleCode, roleLabels } from 'shared';
import { useAuthStore, type LoginResult } from '@/store/auth';
import { api } from '@/lib/api';

export function IdentityPicker({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const current = useAuthStore((state) => state.user);
  const [role, setRole] = useState<RoleCode>((current?.role as RoleCode) ?? RoleCode.Teacher);
  const [userId, setUserId] = useState(current?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function login(id: string, selected: RoleCode) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { data } = await api.post<LoginResult>(
        '/auth/dev-login',
        id ? { userId: id } : { role: selected },
      );
      useAuthStore.getState().signIn(data);
      router.replace(data.user.role === 'SecurityGuard' ? '/takeout/gate' : '/workspace');
    } catch {
      setError('登录失败，请确认本地服务已启动且已导入种子数据。');
    } finally {
      setBusy(false);
    }
  }
  if (compact)
    return (
      <div className="relative">
        <select
          aria-label="切换身份"
          className="max-w-40 rounded border bg-white px-2 py-2 text-sm"
          value={current?.id ?? ''}
          disabled={busy}
          onChange={(e) => void login(e.target.value, role)}
        >
          {demoUsers.map((user) => (
            <option key={user.id} value={user.id}>
              {user.fullName}
            </option>
          ))}
        </select>
        {error && (
          <p
            role="alert"
            className="absolute right-0 z-30 mt-2 w-60 rounded bg-danger-light p-3 text-sm text-danger"
          >
            {error}
          </p>
        )}
      </div>
    );
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        void login(userId, role);
      }}
    >
      <label className="block text-sm font-medium">
        角色
        <select
          className="mt-2 block w-full rounded-md border px-3 py-3"
          value={role}
          onChange={(e) => {
            setRole(e.target.value as RoleCode);
            setUserId('');
          }}
        >
          {Object.values(RoleCode).map((code) => (
            <option key={code} value={code}>
              {roleLabels[code]} · {databaseRoles[code]}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium">
        示例用户
        <select
          className="mt-2 block w-full rounded-md border px-3 py-3"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
        >
          <option value="">该角色的默认账号</option>
          {demoUsers
            .filter((user) => user.role === role)
            .map((user) => (
              <option key={user.id} value={user.id}>
                {user.fullName}
              </option>
            ))}
        </select>
      </label>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        disabled={busy}
        className="w-full rounded-md bg-primary py-3 font-medium text-white hover:bg-primary-dark disabled:opacity-60"
      >
        {busy ? '正在登录…' : '一键登录'}
      </button>
    </form>
  );
}
