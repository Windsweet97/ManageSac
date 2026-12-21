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
  return (
    <section
      className={clsx(
        'flex min-h-[320px] flex-col items-center justify-center px-4 text-center',
        className,
      )}
    >
      <IconLock aria-hidden="true" size={48} className="mb-4 text-gray-400" />
      <h1 className="mb-2 text-xl font-medium text-gray-900">{title}</h1>
      <p className="text-sm text-gray-500">{description}</p>
      {helpText && <p className="mt-1 text-sm text-gray-500">{helpText}</p>}
      <div className="mt-6">
        {action ?? (
          <Link
            href={backHref}
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-white transition-colors hover:bg-primary-dark focus:outline-none focus:ring-2 focus:ring-primary/30 focus:ring-offset-1"
          >
            {backLabel}
          </Link>
        )}
      </div>
    </section>
  );
}

export type { ForbiddenStateProps };
