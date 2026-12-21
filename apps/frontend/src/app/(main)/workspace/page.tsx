'use client';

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
                {mealLabel(meal)}
                {overview.currentMeal === meal && (
                  <span className="rounded-md bg-primary-light px-2 py-1 text-xs text-primary-dark">
                    当前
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
                  待领取 <strong className="ml-1 font-semibold text-ink">{pending}</strong>
                </span>
                <span className="min-w-20">
                  已领取 <strong className="ml-1 font-semibold text-ink">{confirmed}</strong>
                </span>
              </span>
              <span className="col-start-2 row-start-1 inline-flex items-center gap-1 text-sm text-muted group-hover:text-primary lg:col-auto lg:row-auto">
                查看名单 <IconChevronRight size={16} aria-hidden />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default function WorkspacePage() {
  const user = useAuthStore((state) => state.user);
  const canRead = !!user && canViewTakeout(user);
  const { data, error, loading, reload } = useRead<Overview>(canRead ? '/takeout/overview' : null);
  if (!user) return null;
  if (error?.status === 403) return <ForbiddenState backHref="/login" backLabel="切换身份" />;
  const Icon = identities[user.role].icon;

  return (
    <div className="space-y-6">
      <header className="page-heading">
        <div>
          <h1>工作台</h1>
          <p className="mt-2 text-sm text-muted">
            {user.fullName} · {roleLabels[user.role]}
          </p>
        </div>
        {canRead && (
          <Link
            href="/takeout"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-white hover:bg-primary-dark"
          >
            <IconUsersGroup size={18} aria-hidden />{' '}
            {user.isHomeroomTeacher ? '管理学生规则' : '查看学生规则'}
          </Link>
        )}
      </header>
      {canRead ? (
        <section className="panel p-4 sm:p-6" aria-labelledby="overview-title">
          <div className="page-heading mb-2 border-b border-line pb-4">
            <div>
              <h2 id="overview-title" className="text-lg">
                今日外卖领取
              </h2>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
                <IconCalendar size={16} aria-hidden />
                {data?.date ?? '读取学校日期…'}
                <span aria-hidden>·</span>
                {user.role === 'Teacher'
                  ? '所带班级'
                  : user.role === 'Coordinator'
                    ? '授权年级'
                    : '全校'}
              </p>
            </div>
            <Button variant="secondary" disabled={loading} onClick={reload}>
              <IconRefresh size={16} aria-hidden />
              刷新
            </Button>
          </div>
          {loading && <SkeletonLoader count={3} variant="card" />}
          {error && (
            <ErrorState
              description={error.message}
              requestId={error.requestId}
              onRetry={reload}
              action={<Button onClick={reload}>重新加载</Button>}
            />
          )}
          {data && <MealOverview overview={data} />}
        </section>
      ) : (
        <section className="panel flex flex-col items-start gap-4 p-6">
          <Icon size={28} className="text-muted" aria-hidden />
          <h2>当前身份暂无可用模块</h2>
          <p className="max-w-md text-sm leading-6 text-muted">
            可切换到教师账号设置外卖规则，或用门岗账号确认领取。
          </p>
          <Link href="/login" className="text-link inline-flex min-h-11 items-center gap-2 text-sm">
            选择其他身份 <IconArrowRight size={16} aria-hidden />
          </Link>
        </section>
      )}
    </div>
  );
}
