import { useTranslation } from '@/lib/language';
import clsx from 'clsx';

interface SkeletonLoaderProps {
  variant?: 'row' | 'card';
  count?: number;
  label?: string;
}

export function SkeletonLoader({
  variant = 'row',
  count = 5,
  label = '正在加载',
}: SkeletonLoaderProps) {
  const t = useTranslation();

  return (
    <div className="space-y-2" role="status" aria-label={t(label)} aria-busy="true">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          aria-hidden
          className={clsx(
            'animate-pulse rounded-lg bg-neutral-100',
            variant === 'row' ? 'h-12' : 'h-24',
          )}
        />
      ))}
    </div>
  );
}
