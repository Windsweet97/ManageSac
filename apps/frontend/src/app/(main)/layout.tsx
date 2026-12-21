'use client';
import { useTranslation } from '@/lib/language';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth';
import { AppShell } from '@/components/layout/AppShell';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const t = useTranslation();

  const { ready, restore, user, expiresAt, clear } = useAuthStore();
  const router = useRouter();
  const path = usePathname();
  const gateRedirect =
    user?.role === 'SecurityGuard' && path !== '/takeout/gate' && path !== '/campus';

  useEffect(() => {
    restore();
  }, [restore]);
  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace('/login');
    else if (gateRedirect) router.replace('/takeout/gate');
  }, [ready, user, router, gateRedirect]);
  useEffect(() => {
    if (!expiresAt) return;
    const timeout = window.setTimeout(clear, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timeout);
  }, [expiresAt, clear]);

  if (!ready || !user || gateRedirect)
    return (
      <main role="status" className="p-6 text-sm text-muted">
        {t('正在确认登录身份…')}
      </main>
    );

  return (
    <AppShell key={user.id + ':' + user.role} path={path} user={user}>
      {children}
    </AppShell>
  );
}
