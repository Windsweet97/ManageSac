'use client';
import { useTranslation } from '@/lib/language';

import { useState } from 'react';
import Link from 'next/link';
import { IconChevronRight, IconLogout2, IconMenu2 } from '@tabler/icons-react';
import clsx from 'clsx';
import { roleLabels } from 'shared';
import { useAuthStore, type SessionUser } from '@/store/auth';
import { Dialog } from '@/components/ui/Dialog';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { ToastContainer } from '@/components/ui/Toast';
import { Brand } from './Brand';
import { LanguageSwitch } from '@/lib/language';
import { IdentitySwitch } from './IdentitySwitch';
import { menuFor } from './navigation';

interface ShellProps {
  user: SessionUser;
  path: string;
  children: React.ReactNode;
}

export function AppShell({ user, path, children }: ShellProps) {
  const t = useTranslation();

  const [open, setOpen] = useState(false);
  const menu = menuFor(user);
  const current = menu.find(({ href }) => href === path);
  const home = menu[0];
  const logout = useAuthStore((state) => state.clear);

  const navigation = (
    <div className="flex min-h-0 flex-1 flex-col justify-between overflow-y-auto px-4 py-6">
      <nav aria-label={t('模块导航')} className="grid gap-2">
        {menu.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            onClick={() => setOpen(false)}
            aria-current={path === href ? 'page' : undefined}
            className={clsx(
              'flex min-h-11 items-center gap-3 rounded-lg px-4 text-sm font-medium',
              path === href
                ? 'bg-primary-light text-primary-dark'
                : 'text-muted hover:bg-neutral-100 hover:text-ink',
            )}
          >
            <Icon size={20} aria-hidden />
            {t(label)}
          </Link>
        ))}
      </nav>
      <div className="mt-8 border-t border-line pt-4">
        <button
          type="button"
          onClick={logout}
          className="flex min-h-11 w-full items-center gap-3 rounded-lg px-4 text-sm font-medium text-muted hover:bg-neutral-100 hover:text-ink"
        >
          <IconLogout2 size={20} aria-hidden />
          {t('退出登录')}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh">
      <a
        className="sr-only z-toast bg-white focus:not-sr-only focus:fixed focus:p-4"
        href="#content"
      >
        {t('跳到主要内容')}
      </a>
      <header className="fixed inset-x-0 top-0 z-header flex h-[var(--topbar-height)] items-center gap-2 border-b border-line bg-white px-2 lg:px-0 lg:pr-6">
        <button
          aria-label={t('展开导航')}
          aria-expanded={open}
          aria-haspopup="dialog"
          type="button"
          onClick={() => setOpen(true)}
          className="icon-button lg:hidden"
        >
          <IconMenu2 size={22} aria-hidden />
        </button>
        <Link
          href={home.href}
          aria-label={t('ManageSac 首页')}
          className="mr-auto flex shrink-0 max-[374px]:[&_.brand-mark]:hidden items-center lg:mr-0 lg:h-full lg:w-[var(--sidebar-width)] lg:border-r lg:border-line lg:px-6"
        >
          <Brand />
        </Link>
        <nav
          className="mr-auto hidden items-center gap-2 pl-6 text-sm lg:flex"
          aria-label={t('面包屑')}
        >
          {current !== home && (
            <>
              <Link href={home.href} className="text-muted hover:text-primary">
                {t(home.label)}
              </Link>
              <IconChevronRight size={14} aria-hidden className="text-muted" />
            </>
          )}
          <span aria-current="page" className="font-medium">
            {t(current?.label ?? '无访问权限')}
          </span>
        </nav>
        <span className="mr-2 hidden border-r border-line pr-4 text-sm text-muted sm:block">
          {t(roleLabels[user.role])}
        </span>
        <LanguageSwitch />
        <IdentitySwitch />
      </header>
      <aside className="fixed inset-y-0 left-0 top-[var(--topbar-height)] hidden w-[var(--sidebar-width)] flex-col border-r border-line bg-white lg:flex">
        {navigation}
      </aside>
      {open && (
        <Dialog placement="left" title={t('模块导航')} onClose={() => setOpen(false)}>
          {navigation}
        </Dialog>
      )}
      <main
        id="content"
        tabIndex={-1}
        className="min-w-0 pt-[var(--topbar-height)] focus:outline-none lg:ml-[var(--sidebar-width)]"
      >
        <div className="mx-auto max-w-7xl p-4 pb-12 lg:p-8">
          {current ? children : <ForbiddenState />}
        </div>
      </main>
      <ToastContainer />
    </div>
  );
}
