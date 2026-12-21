'use client';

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
  title = '出现了一些问题',
  description = '页面加载失败，请稍后重试。',
  requestId,
  onRetry,
  retryLabel = '重试',
  backHref = '/workspace',
  backLabel = '返回工作台',
  action,
  className,
}: ErrorStateProps) {
  return (
    <section
      role="alert"
      className={clsx(
        'flex min-h-[320px] flex-col items-center justify-center px-4 text-center',
        className,
      )}
    >
      <IconAlertTriangle aria-hidden="true" size={48} className="mb-4 text-danger" />
      <h1 className="mb-2 text-xl font-medium text-gray-900">{title}</h1>
      <p className="text-sm text-gray-500">{description}</p>
      {requestId && <p className="mt-2 text-xs text-gray-400">错误代码：{requestId}</p>}
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {action ?? (
          <>
            {onRetry && <Button onClick={onRetry}>{retryLabel}</Button>}
            <Link
              href={backHref}
              className="inline-flex h-10 items-center justify-center rounded-md border border-gray-300 bg-white px-4 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-gray-200 focus:ring-offset-1"
            >
              {backLabel}
            </Link>
          </>
        )}
      </div>
    </section>
  );
}

export type { ErrorStateProps };
