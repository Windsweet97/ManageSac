'use client';
import { useTranslation } from '@/lib/language';

import { useCallback, useState } from 'react';
import { IconCalendar, IconRefresh } from '@tabler/icons-react';
import type { Today } from 'shared';
import { useAuthStore } from '@/store/auth';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { Search } from '@/components/ui/Search';
import { Tabs } from '@/components/ui/Tabs';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { useCommand } from '@/lib/use-command';
import { MealPicker } from '../meal-picker';
import { useDaily } from '../use-daily';
import { GateList } from './gate-list';
import { PickupDialog, type PickupAction, type Tab } from './pickup-dialog';

function stillListed(action: PickupAction, today: Today | null) {
  return (
    today?.date === action.date &&
    today.meal === action.meal &&
    today[action.kind].some(
      (row) =>
        row.studentId === action.student.studentId &&
        row.studentName === action.student.studentName &&
        row.homeroomClassName === action.student.homeroomClassName &&
        (action.kind === 'pending' || row.pickupId === action.student.pickupId),
    )
  );
}

export default function TakeoutGatePage() {
  const t = useTranslation();

  const role = useAuthStore((state) => state.user?.role);
  return role === 'SecurityGuard' ? (
    <Gate />
  ) : (
    <ForbiddenState description={t('此页面仅供门岗保安使用。')} />
  );
}

function Gate() {
  const t = useTranslation();

  const [tab, setTab] = useState<Tab>('pending');
  const [query, setQuery] = useState('');
  const clearQuery = useCallback(() => setQuery(''), []);
  const [action, setAction] = useState<PickupAction | null>(null);
  const [feedback, setFeedback] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const { busy, submit } = useCommand();
  const { meal, today, checkedAt, loading, error, refresh, chooseMeal } = useDaily({
    poll: true,
    paused: busy || forbidden,
  });
  const blocked = busy || loading || unknown || !today || !!error;

  async function confirm() {
    if (busy || !action || unknown) return;
    if (!navigator.onLine || blocked || !stillListed(action, today)) {
      setAction(null);
      setFeedback(
        navigator.onLine
          ? '名单已变化，请刷新后重新核对。'
          : '当前离线，未提交领取操作，请连接网络后刷新核对。',
      );
      await refresh();
      return;
    }
    setFeedback('');
    const confirming = action.kind === 'pending';
    const result = confirming
      ? await submit(
          '/takeout/pickups',
          { studentId: action.student.studentId, meal: action.meal },
          { 'X-School-Date': action.date },
        )
      : await submit('/takeout/pickups/' + action.student.pickupId + '/void', {});
    if (!result) return;
    setAction(null);
    if (result.kind === 'ok') {
      setTab(confirming ? 'confirmed' : 'pending');
      setFeedback(action.student.studentName + (confirming ? ' 已确认领取。' : ' 已撤销确认。'));
    } else if (result.error.status === 403) {
      setForbidden(true);
      return;
    } else if (result.kind === 'unknown') {
      setUnknown(true);
      setFeedback('结果未知，请刷新核对。请先核对待领取和已领取名单，再恢复操作。');
    } else {
      setFeedback(
        result.error.status === 409
          ? '学生已不符合条件或领取状态已变化，请核对刷新后的名单。'
          : result.error.message,
      );
    }
    await refresh();
  }

  if (forbidden || error?.status === 403)
    return (
      <ForbiddenState
        description={t('当前账号无门岗访问权限。')}
        backHref="/login"
        backLabel={t('返回登录')}
      />
    );

  return (
    <div className="space-y-4">
      <header className="page-heading">
        <h1>{t('外卖领取')}</h1>
        <Button variant="secondary" disabled={busy || loading} onClick={() => void refresh()}>
          <IconRefresh size={16} aria-hidden className={loading ? 'animate-spin' : ''} />
          {t(loading ? '刷新中…' : '刷新核对')}
        </Button>
      </header>
      <div className="page-heading">
        <MealPicker
          value={meal}
          disabled={busy || unknown}
          onChange={(next) => {
            if (next !== meal) {
              setAction(null);
              setFeedback('');
              chooseMeal(next);
            }
          }}
        />
        {today && (
          <p className="flex w-full flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm text-muted sm:w-auto">
            <span className="inline-flex items-center gap-2">
              <IconCalendar size={16} aria-hidden />
              {today.date}
              <span className="hidden lg:inline">· {today.timeZone}</span>
            </span>
            {checkedAt && (
              <time dateTime={checkedAt.toISOString()} title={t(today.timeZone)}>
                {t('上次核对')}{' '}
                {checkedAt.toLocaleTimeString('en-GB', {
                  timeZone: today.timeZone,
                  hourCycle: 'h23',
                })}
              </time>
            )}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="notice bg-danger-light text-danger">
          {t(error.message)}
          {t(error.requestId && '（错误代码：' + error.requestId + '）')}
        </p>
      )}
      {feedback && (
        <div
          role={unknown ? 'alert' : 'status'}
          className={
            unknown
              ? 'notice flex-wrap bg-warning-light text-warning'
              : 'notice bg-neutral-100 text-ink'
          }
        >
          <p>{t(feedback)}</p>
          {unknown && (
            <Button
              variant="secondary"
              disabled={!today || loading || busy}
              onClick={() => {
                setUnknown(false);
                setFeedback('已核对最新名单，可继续操作。');
              }}
            >
              {t('已核对，恢复操作')}
            </Button>
          )}
        </div>
      )}
      <Tabs<Tab>
        label={t('领取状态')}
        panel="gate-list"
        value={tab}
        busy={loading}
        onChange={setTab}
        options={[
          { value: 'pending', label: '待领取', count: today?.pending.length ?? '—' },
          { value: 'confirmed', label: '已领取', count: today?.confirmed.length ?? '—' },
        ]}
      >
        <div className="mb-4 max-w-md">
          <Search label={t('搜索学生姓名')} value={query} onChange={setQuery} />
        </div>
        {loading && !today ? (
          <SkeletonLoader label={t('正在加载门岗名单')} variant="card" count={3} />
        ) : !today ? (
          <EmptyState
            title={t('名单暂不可用')}
            description={t('请检查连接后刷新核对，当前无法确认或撤销领取。')}
          />
        ) : (
          <GateList
            key={[today.date, today.meal, tab, query].join(':')}
            today={today}
            tab={tab}
            query={query}
            disabled={blocked}
            onSelect={setAction}
            onClear={clearQuery}
          />
        )}
      </Tabs>
      {action && (
        <PickupDialog
          action={action}
          busy={busy}
          onSubmit={confirm}
          onClose={() => setAction(null)}
        />
      )}
    </div>
  );
}
