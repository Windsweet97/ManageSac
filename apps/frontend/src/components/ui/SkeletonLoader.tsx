import clsx from 'clsx';

interface SkeletonLoaderProps {
  variant?: 'row' | 'card';
  count?: number;
}

export function SkeletonLoader({ variant = 'row', count = 5 }: SkeletonLoaderProps) {
  if (variant === 'card') {
    return (
      <div className="grid gap-4">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="rounded-lg border border-gray-200 p-4">
            <div className="h-4 bg-gray-100 rounded animate-pulse w-1/3 mb-3" />
            <div className="h-3 bg-gray-100 rounded animate-pulse w-2/3 mb-2" />
            <div className="h-3 bg-gray-100 rounded animate-pulse w-1/2" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className={clsx(
            'h-12 bg-gray-100 rounded animate-pulse',
            i === 0 && 'w-full',
            i === 1 && 'w-11/12',
            i === 2 && 'w-5/6',
            i === 3 && 'w-3/4',
            i === 4 && 'w-2/3',
          )}
        />
      ))}
    </div>
  );
}
