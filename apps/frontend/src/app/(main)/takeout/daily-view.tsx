import { demoName, useTranslation } from '@/lib/language';
import { useState } from 'react';
import { IconRefresh } from '@tabler/icons-react';
import { schoolTime, type Meal, type Pickup } from 'shared';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { Pagination } from '@/components/ui/Pagination';
import { TakeoutAvatar } from './takeout-avatar';
import { MealPicker } from './meal-picker';
import { useDaily } from './use-daily';

const GROUP_SIZE = 30;
function PickupGroup({
  title,
  rows,
  timeZone,
}: {
  title: string;
  rows: Pickup[];
  timeZone: string;
}) {
  const t = useTranslation();

  const [requested, setPage] = useState(1);
  const page = Math.max(1, Math.min(requested, Math.ceil(rows.length / GROUP_SIZE)));
  return (
    <section aria-label={t(title)} className="panel px-4 pb-4 sm:px-6">
      <h2 className="border-b border-line py-4">
        {t(title)}{' '}
        <span className="ml-1 rounded-md bg-neutral-100 px-2 py-1 text-sm font-medium text-muted">
          {rows.length}
        </span>
      </h2>
      {!rows.length ? (
        <p className="py-12 text-center text-sm text-muted">
          {t('暂无')}
          {t(title)}
          {t('学生')}
        </p>
      ) : (
        <ul className="divide-y divide-line">
          {rows.slice((page - 1) * GROUP_SIZE, page * GROUP_SIZE).map((row) => (
            <li key={row.studentId} className="flex min-w-0 items-center gap-3 py-4">
              <TakeoutAvatar name={demoName(row.studentName, t)} />
              <div className="min-w-0 break-words">
                <p className="text-sm font-medium">{demoName(row.studentName, t)}</p>
                <p className="mt-1 text-xs text-muted">{t(row.homeroomClassName || '未分班')}</p>
                {row.status === 'CONFIRMED' && (
                  <p className="mt-1 text-xs text-muted">
                    {t(row.confirmedAt ? schoolTime(row.confirmedAt, timeZone) : '未记录')}{' '}
                    {t('· 确认人：')}
                    {t(row.confirmedByName || '未记录')}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} size={GROUP_SIZE} total={rows.length} onChange={setPage} />
    </section>
  );
}

export function DailyView({
  initial,
  onMealChange,
}: {
  initial?: Meal;
  onMealChange: (meal: Meal) => void;
}) {
  const t = useTranslation();

  const { today, error, loading, meal, refresh } = useDaily({ initial });
  if (error?.status === 403) return <ForbiddenState />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <MealPicker value={meal} onChange={onMealChange} />
        <p className="mr-auto text-sm text-muted">
          {today ? (
            <>
              {today.date}
              <span className="hidden xl:inline"> · {today.timeZone}</span> {t('· 仅查看领取情况')}
            </>
          ) : (
            t('读取学校日期…')
          )}
        </p>
        <Button variant="secondary" onClick={() => void refresh()} disabled={loading}>
          <IconRefresh size={16} aria-hidden />
          {t('刷新')}
        </Button>
      </div>
      {error && (
        <ErrorState
          description={t(error.message)}
          requestId={error.requestId}
          onRetry={() => void refresh()}
        />
      )}
      {loading && !today && (
        <SkeletonLoader label={t('正在加载今日领取')} variant="card" count={2} />
      )}
      {today && (
        <div className="grid items-start gap-4 lg:grid-cols-2" key={today.date + today.meal}>
          <PickupGroup title={t('待领取')} rows={today.pending} timeZone={today.timeZone} />
          <PickupGroup title={t('已领取')} rows={today.confirmed} timeZone={today.timeZone} />
        </div>
      )}
    </div>
  );
}
