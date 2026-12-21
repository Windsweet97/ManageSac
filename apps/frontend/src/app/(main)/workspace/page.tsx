'use client';
import { demoName, useTranslation } from '@/lib/language';

import { Announcements } from './Announcements';
import Link from 'next/link';
import {
  IconArrowRight,
  IconChevronRight,
  IconRefresh,
  IconCalendar,
  IconUsersGroup,
} from '@tabler/icons-react';
import { type Overview, roleLabels } from 'shared';
import { useAuthStore } from '@/store/auth';
import { useRead } from '@/lib/use-read';
import { canViewTakeout } from '@/components/layout/navigation';
import { identities } from '@/components/layout/identities';
import { Button } from '@/components/ui/Button';
import { ErrorState } from '@/components/ui/ErrorState';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { mealIcons, mealLabel } from '../takeout/meal-picker';

function MealOverview({ overview }: { overview: Overview }) {
  const t = useTranslation();

  return (
    <ul className="divide-y divide-line">
      {overview.meals.map(({ meal, pending, confirmed }) => {
        const total = pending + confirmed;
        const Icon = mealIcons[meal];
        const fraction = total ? Math.round((confirmed / total) * 100) : 0;
        return (
          <li key={meal}>
            <Link
              href={'/takeout?view=today&meal=' + meal}
              className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 rounded-lg px-2 py-5 hover:bg-neutral-50 lg:grid-cols-[minmax(144px,1fr)_minmax(0,2fr)_auto_auto] lg:gap-8"
            >
              <span className="flex items-center gap-2 font-medium">
                <Icon size={20} className="text-muted" aria-hidden />
                {t(mealLabel(meal))}
                {overview.currentMeal === meal && (
                  <span className="rounded-md bg-primary-light px-2 py-1 text-xs text-primary-dark">
                    {t('当前')}
                  </span>
                )}
              </span>
              <span className="col-span-2 row-start-2 flex items-center gap-4 lg:col-span-1 lg:row-auto">
                <span className="h-2 flex-1 overflow-hidden rounded bg-neutral-100" aria-hidden>
                  <span
                    className="block h-full rounded bg-primary"
                    style={{ width: fraction + '%' }}
                  />
                </span>
                <span className="min-w-10 text-right text-sm text-muted">
                  {total ? fraction + '%' : '—'}
                </span>
              </span>
              <span className="col-span-2 flex gap-6 text-sm text-muted lg:col-span-1">
                <span className="min-w-20">
                  {t('待领取')} <strong className="ml-1 font-semibold text-ink">{pending}</strong>
                </span>
                <span className="min-w-20">
                  {t('已领取')} <strong className="ml-1 font-semibold text-ink">{confirmed}</strong>
                </span>
              </span>
              <span className="col-start-2 row-start-1 inline-flex items-center gap-1 text-sm text-muted group-hover:text-primary lg:col-auto lg:row-auto">
                {t('查看名单')} <IconChevronRight size={16} aria-hidden />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function WorkspacePage() {
  const t = useTranslation();

  const user = useAuthStore((state) => state.user);
  const canRead = !!user && canViewTakeout(user);
  const { data, error, loading, reload } = useRead<Overview>(canRead ? '/takeout/overview' : null);
  if (!user) return null;

  const Icon = identities[user.role].icon;

  return (
    <div className="space-y-6">
      <header className="page-heading">
        <div>
          <h1>{t('工作台')}</h1>
          <p className="mt-2 text-sm text-muted">
            {demoName(user.fullName ?? '', t)} · {t(roleLabels[user.role])}
          </p>
        </div>
        {canRead && (
          <Link
            href="/takeout"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary-dark"
          >
            <IconUsersGroup size={18} aria-hidden />{' '}
            {t(user.isHomeroomTeacher ? '管理学生规则' : '查看学生规则')}
          </Link>
        )}
      </header>
      <Announcements />
      {error?.status === 403 ? (
        <ForbiddenState backHref="/login" backLabel={t('切换身份')} />
      ) : canRead ? (
        <section className="panel p-4 sm:p-6" aria-labelledby="overview-title">
          <div className="page-heading mb-2 border-b border-line pb-4">
            <div>
              <h2 id="overview-title" className="text-lg">
                {t('今日外卖领取')}
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                <IconCalendar size={16} aria-hidden />
                {t(data?.date ?? '读取学校日期…')}
                <span aria-hidden>·</span>
                {t(
                  user.role === 'Teacher'
                    ? '所带班级'
                    : user.role === 'Coordinator'
                      ? '授权年级'
                      : '全校',
                )}
              </p>
            </div>
            <Button variant="secondary" disabled={loading} onClick={reload}>
              <IconRefresh size={16} aria-hidden />
              {t('刷新')}
            </Button>
          </div>
          {loading && <SkeletonLoader count={3} variant="card" />}
          {error && (
            <ErrorState
              description={t(error.message)}
              requestId={error.requestId}
              onRetry={reload}
              action={<Button onClick={reload}>{t('重新加载')}</Button>}
            />
          )}
          {data && <MealOverview overview={data} />}
        </section>
      ) : (
        <section className="panel flex flex-col items-start gap-4 p-6">
          <Icon size={28} className="text-muted" aria-hidden />
          <h2>{t('校園工作台')}</h2>
          <p className="max-w-md text-sm leading-6 text-muted">
            {t('開啟校園服務，查看此帳號可用的功能。')}
          </p>
          <Link
            href="/campus"
            className="text-link inline-flex min-h-11 items-center gap-2 text-sm"
          >
            {t('開啟校園服務')} <IconArrowRight size={16} aria-hidden />
          </Link>
        </section>
      )}
    </div>
  );
}
