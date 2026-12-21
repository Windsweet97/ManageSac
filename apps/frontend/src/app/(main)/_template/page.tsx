'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { ForbiddenState } from '@/components/ui/ForbiddenState';

type Student = { id: string; fullName: string };

export default function TemplatePage() {
  const [rows, setRows] = useState<Student[] | null>(null);
  const [error, setError] = useState<number | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    setError(null);
    api
      .get<Student[]>('/template/students', { signal: controller.signal })
      .then(({ data }) => {
        if (!controller.signal.aborted) setRows(data);
      })
      .catch((reason) => {
        if (!controller.signal.aborted) setError(reason.response?.status ?? 500);
      });
    return () => controller.abort();
  }, [revision]);
  if (error === 403) return <ForbiddenState />;
  if (error) return <ErrorState onRetry={() => setRevision((value) => value + 1)} />;
  return (
    <section className="rounded-lg border bg-white p-5">
      <h1 className="text-xl font-semibold">学生名册</h1>
      {rows === null ? (
        <p role="status">正在加载…</p>
      ) : rows.length ? (
        <ul className="divide-y">
          {rows.map((row) => (
            <li key={row.id} className="py-3">
              {row.fullName}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="当前范围内暂无学生" />
      )}
    </section>
  );
}
