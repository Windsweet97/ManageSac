'use client';
import { useTranslation } from '@/lib/language';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { type Meal, mealOptions } from 'shared';
import { useAuthStore } from '@/store/auth';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { Tabs } from '@/components/ui/Tabs';
import { DailyView } from './daily-view';
import { RosterView } from './roster-view';

const views = [
  { value: 'students', label: '学生名单' },
  { value: 'today', label: '今日领取' },
] as const;

// 只把视图和餐次写入地址，刷新可恢复。姓名和勾选对象只保留在当前页面。
function changeView(view: 'students' | 'today', meal?: Meal) {
  const query = view === 'today' ? '?view=today' + (meal ? '&meal=' + meal : '') : '';
  window.history.replaceState(null, '', '/takeout' + query);
}

function Management() {
  const t = useTranslation();

  const params = useSearchParams();
  const initial = mealOptions.find(({ value }) => value === params?.get('meal'))?.value;
  const tab = params?.get('view') === 'today' ? 'today' : 'students';
  const [forbidden, setForbidden] = useState(false);
  const [unknown, setUnknown] = useState('');
  if (forbidden) return <ForbiddenState />;
  return (
    <div className="space-y-4">
      <h1>{t('外卖管理')}</h1>
      <Tabs
        label={t('外卖管理视图')}
        panel="takeout-panel"
        options={views}
        value={tab}
        onChange={(next) => {
          if (next !== tab) changeView(next);
        }}
      >
        {tab === 'today' ? (
          <DailyView
            key={initial}
            initial={initial}
            onMealChange={(meal) => changeView('today', meal)}
          />
        ) : (
          <RosterView
            unknown={unknown}
            setUnknown={setUnknown}
            onForbidden={() => setForbidden(true)}
          />
        )}
      </Tabs>
    </div>
  );
}

export default function TakeoutPage() {
  const role = useAuthStore((state) => state.user?.role);
  if (!role || !['Admin', 'Principal', 'Coordinator', 'Teacher'].includes(role))
    return <ForbiddenState />;
  return (
    <Suspense fallback={<SkeletonLoader />}>
      <Management />
    </Suspense>
  );
}
