'use client';
import { demoName, useTranslation } from '@/lib/language';

import { useRead } from '@/lib/use-read';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';

type Student = { id: string; fullName: string };

export default function TemplatePage() {
  const t = useTranslation();

  const { data, error, loading, reload } = useRead<Student[]>('/template/students');
  if (error?.status === 403) return <ForbiddenState />;
  return (
    <section className="panel space-y-4 p-6">
      <h1>{t('学生名册')}</h1>
      {loading && <SkeletonLoader />}
      {error && (
        <ErrorState description={t(error.message)} requestId={error.requestId} onRetry={reload} />
      )}
      {data &&
        (data.length ? (
          <ul className="divide-y divide-line">
            {data.map((row) => (
              <li key={row.id} className="py-4">
                {demoName(row.fullName, t)}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title={t('当前范围内暂无学生')} />
        ))}
    </section>
  );
}
