'use client';

import { IconChevronDown } from '@tabler/icons-react';
import { demoUsers, roleLabels } from 'shared';
import { useAuthStore } from '@/store/auth';
import { identities, identityRoles } from './identities';
import { useLogin } from './use-login';

export function IdentitySwitch() {
  const current = useAuthStore((state) => state.user);
  const { login, busy, error } = useLogin();
  if (!current) return null;
  const Icon = identities[current.role].icon;
  return (
    <div className="relative min-w-0">
      <label className="relative flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 hover:bg-neutral-100 focus-within:ring-2 focus-within:ring-primary">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-neutral-100 max-[374px]:hidden">
          <Icon size={18} aria-hidden />
        </span>
        <span className="max-w-32 truncate text-sm font-medium">
          {busy ? '切换中…' : current.fullName || roleLabels[current.role]}
        </span>
        <IconChevronDown aria-hidden size={16} className="text-muted" />
        <select
          aria-label="切换身份"
          title="切换身份"
          disabled={busy}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          value={current.id}
          onChange={(event) => void login({ userId: event.target.value })}
        >
          {identityRoles.map((role) => (
            <optgroup key={role} label={roleLabels[role]}>
              {demoUsers
                .filter((user) => user.role === role)
                .map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.fullName}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      {error && (
        <p
          role="alert"
          className="notice absolute right-0 mt-2 w-64 bg-danger-light text-danger shadow-surface"
        >
          {error}
        </p>
      )}
    </div>
  );
}
