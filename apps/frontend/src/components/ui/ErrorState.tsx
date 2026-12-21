'use client';
import { useTranslation } from '@/lib/language';

import Link from 'next/link';
import { IconAlertTriangle } from '@tabler/icons-react';
import clsx from 'clsx';
import { Button } from './Button';

interface ErrorStateProps {
  title?: string;
  description?: string;
  requestId?: string | null;
  onRetry?: () => void;
  retryLabel?: string;
  backHref?: string;
  backLabel?: string;
  action?: React.ReactNode;
  className?: string;
}

export function ErrorState({
  title = '暂时无法加载',
  description = '页面加载失败，请稍后重试。',
  requestId,
  onRetry,
  retryLabel = '重试',
  backHref = '/workspace',
  backLabel = '返回工作台',
  action,
  className,
}: ErrorStateProps) {
  const t = useTranslation();

  return (
    <section
      role="alert"
      className={clsx(
        'flex min-h-[320px] flex-col items-center justify-center px-4 text-center',
        className,
      )}
    >
      <IconAlertTriangle aria-hidden="true" size={36} className="mb-4 text-danger" />
      <h2 className="mb-2 text-lg font-semibold text-ink">{t(title)}</h2>
      <p className="text-sm text-muted">{t(description)}</p>
      {requestId && (
        <p className="mt-2 text-xs text-muted">
          {t('错误代码：')}
          {requestId}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {action ?? (
          <>
            {onRetry && <Button onClick={onRetry}>{t(retryLabel)}</Button>}
            <Link
              href={backHref}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-white px-4 text-sm font-medium text-ink transition-colors hover:bg-neutral-50 "
            >
              {t(backLabel)}
            </Link>
          </>
        )}
      </div>
    </section>
  );
}

export type { ErrorStateProps };
