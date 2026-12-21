'use client';
import { useTranslation } from '@/lib/language';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/store/auth';

export default function Home() {
  const t = useTranslation();

  const router = useRouter();
  useEffect(() => {
    useAuthStore.getState().restore();
    const { user } = useAuthStore.getState();
    router.replace(
      !user ? '/login' : user.role === 'SecurityGuard' ? '/takeout/gate' : '/workspace',
    );
  }, [router]);
  return (
    <main role="status" className="p-6 text-sm text-muted">
      {t('正在打开工作台…')}
    </main>
  );
}
