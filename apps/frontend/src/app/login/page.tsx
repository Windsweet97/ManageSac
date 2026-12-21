'use client';
import { useTranslation } from '@/lib/language';

import { LanguageSwitch } from '@/lib/language';
import { Brand } from '@/components/layout/Brand';
import { IdentityPicker } from '@/components/layout/IdentityPicker';

export default function LoginPage() {
  const t = useTranslation();

  return (
    <main className="grid min-h-dvh place-items-center p-4 sm:p-8">
      <div className="w-full min-w-0 max-w-[912px]">
        <header className="mb-6 flex items-center justify-between gap-2">
          <Brand />
          <LanguageSwitch />
          <span className="inline-flex items-center gap-2 text-sm text-muted">{t('本地演示')}</span>
        </header>
        <div className="panel">
          <IdentityPicker />
        </div>
        <p className="mt-6 text-center text-sm text-muted">
          {t('所有账号与学生资料均为虚构数据。')}
        </p>
      </div>
    </main>
  );
}
