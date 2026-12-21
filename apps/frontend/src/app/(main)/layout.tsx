'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { roleLabels, type RoleCode } from 'shared';
import { useAuthStore } from '@/store/auth';
import { menuFor } from '@/components/layout/navigation';
import { IdentityPicker } from '@/components/layout/IdentityPicker';
import { ToastContainer } from '@/components/ui/Toast';
import { ForbiddenState } from '@/components/ui/ForbiddenState';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const { ready, restore, user, expiresAt, clear } = useAuthStore();
  const router = useRouter();
  const path = usePathname();
  const gateRedirect =
    user?.role === 'SecurityGuard' && path !== '/takeout/gate' && path !== '/workspace';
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
  useEffect(() => {
    setOpen(false);
  }, [path, user?.id]);
  if (!ready || !user || gateRedirect)
    return (
      <main role="status" className="p-6 text-gray-600">
        正在确认登录身份…
      </main>
    );
  const menu = menuFor(user);
  const current = menu.find((item) => item.href === path);
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 border-b bg-white px-4">
        <button
          aria-label="展开导航"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="p-2 md:hidden"
        >
          ☰
        </button>
        <span className="mr-auto font-semibold text-primary-dark">ManageSac</span>
        <span className="hidden text-sm text-gray-500 sm:block">
          {roleLabels[user.role as RoleCode]}
        </span>
        <IdentityPicker key={user.id} compact />
      </header>
      {open && (
        <button
          aria-label="收起导航"
          className="fixed inset-0 top-14 z-10 bg-black/30 md:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 top-14 z-20 w-60 border-r bg-white p-3 md:block ${open ? 'block' : 'hidden'}`}
      >
        <nav aria-label="模块导航" className="space-y-1">
          {menu.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              aria-current={path === item.href ? 'page' : undefined}
              className={`block rounded-md px-4 py-3 text-sm ${path === item.href ? 'bg-primary-light font-semibold text-primary-dark' : 'hover:bg-gray-50'}`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 px-4 pb-8 pt-20 md:ml-60 md:px-8">
        <nav aria-label="面包屑" className="mb-4 flex gap-2 text-sm text-gray-500">
          {user.role !== 'SecurityGuard' && path !== '/workspace' && (
            <>
              <Link href="/workspace">工作台</Link>
              <span aria-hidden="true">/</span>
            </>
          )}
          <span aria-current="page">{current?.label ?? '模块页面'}</span>
        </nav>
        <section key={user.id + ':' + user.role}>{current ? children : <ForbiddenState />}</section>
      </main>
      <ToastContainer />
    </div>
  );
}
