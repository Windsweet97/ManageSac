import { useTranslation } from '@/lib/language';
import Link from 'next/link';
import { IconLock } from '@tabler/icons-react';
import clsx from 'clsx';

interface ForbiddenStateProps {
  title?: string;
  description?: string;
  helpText?: string;
  backHref?: string;
  backLabel?: string;
  action?: React.ReactNode;
  className?: string;
}

export function ForbiddenState({
  title = '无访问权限',
  description = '你没有权限查看此页面。',
  helpText = '如有疑问，请联系管理员。',
  backHref = '/workspace',
  backLabel = '返回工作台',
  action,
  className,
}: ForbiddenStateProps) {
  const t = useTranslation();

  return (
    <section
      className={clsx(
        'flex min-h-[320px] flex-col items-center justify-center px-4 text-center',
        className,
      )}
    >
      <IconLock aria-hidden="true" size={36} className="mb-4 text-muted" />
      <h1 className="mb-2 text-lg font-semibold text-ink">{t(title)}</h1>
      <p className="text-sm text-muted">{t(description)}</p>
      {helpText && <p className="mt-1 text-sm text-muted">{t(helpText)}</p>}
      <div className="mt-6">
        {action ?? (
          <Link
            href={backHref}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-dark "
          >
            {t(backLabel)}
          </Link>
        )}
      </div>
    </section>
  );
}

export type { ForbiddenStateProps };
