'use client';
import { useTranslation } from '@/lib/language';

import { useState } from 'react';
import { IconArrowRight, IconCheck, IconClock, IconSwitchHorizontal } from '@tabler/icons-react';
import { demoUsers, RoleCode, roleLabels } from 'shared';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { identities, identityRoles } from './identities';
import { useLogin } from './use-login';

export function IdentityPicker() {
  const t = useTranslation();

  const [role, setRole] = useState(RoleCode.Teacher);
  const [userId, setUserId] = useState('');
  const { login, busy, error } = useLogin();
  const accounts = demoUsers.filter((user) => user.role === role);
  return (
    <form
      className="grid min-w-0 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        void login(userId ? { userId } : { role });
      }}
    >
      <fieldset className="min-w-0 p-4 min-[375px]:p-5 sm:p-8 md:p-10" disabled={busy}>
        <legend className="sr-only">{t('角色')}</legend>
        <h1>{t('选择登录身份')}</h1>
        <p className="mt-2 text-sm text-muted">{t('先选角色，再选择对应的示例账号。')}</p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:mt-6">
          {identityRoles.map((code) => {
            const Icon = identities[code].icon;
            return (
              <label
                key={code}
                className="flex min-h-12 min-w-0 cursor-pointer items-center gap-2 rounded-lg bg-neutral-50 px-3 text-sm font-medium hover:bg-neutral-100 has-[:checked]:bg-primary-light has-[:checked]:text-primary-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary sm:min-h-14 sm:px-4"
              >
                <input
                  type="radio"
                  name="role"
                  className="sr-only"
                  value={code}
                  checked={role === code}
                  onChange={() => {
                    setRole(code);
                    setUserId('');
                  }}
                />
                <Icon aria-hidden size={20} />
                {t(roleLabels[code])}
                {role === code && (
                  <IconCheck size={16} aria-hidden className="ml-auto text-primary" />
                )}
              </label>
            );
          })}
        </div>
      </fieldset>
      <section
        className="flex min-w-0 flex-col border-t border-line p-4 min-[375px]:p-5 sm:p-8 md:border-l md:border-t-0 md:p-10"
        aria-label={t('账号信息')}
      >
        <div aria-live="polite" className="mb-4 sm:mb-6 md:min-h-24">
          <h2 className="text-xl">{t(roleLabels[role])}</h2>
          <p className="mt-2 max-w-xs text-sm leading-6 text-muted">{t(identities[role].scope)}</p>
        </div>
        <Select
          label={t('示例账号')}
          value={userId}
          disabled={busy || accounts.length === 1}
          options={accounts.map((user, i) => ({ value: i ? user.id : '', label: user.fullName }))}
          onChange={(e) => setUserId(e.target.value)}
        />
        {error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {t(error)}
          </p>
        )}
        <div className="mt-auto pt-4 sm:pt-6">
          <Button type="submit" size="lg" loading={busy} className="w-full">
            {t(busy ? '正在登录…' : '一键登录')}
            {!busy && <IconArrowRight size={18} aria-hidden />}
          </Button>
          <p className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
            <IconClock size={16} aria-hidden /> {t('会话 1 小时')}
            <span className="mx-1 h-3 w-px bg-neutral-200" aria-hidden />
            <IconSwitchHorizontal size={16} aria-hidden /> {t('登录后可切换身份')}
          </p>
        </div>
      </section>
    </form>
  );
}
