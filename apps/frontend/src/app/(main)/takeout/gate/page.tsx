'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { EmptyState } from '@/components/ui/EmptyState';
import { TakeoutAvatar } from '../takeout-avatar';
import { TakeoutDialog } from '../takeout-dialog';
import {
  apiError,
  defaultMeal,
  idempotencyKey,
  mealOptions,
  unknownWrite,
  type Meal,
  type Pickup,
  type Today,
} from '../takeout';

type Tab = 'pending' | 'confirmed';
type Action = { student: Pickup; date: string; kind: Tab };
const control =
  'min-h-11 rounded-lg px-4 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50';

export default function TakeoutGatePage() {
  const role = useAuthStore((state) => state.user?.role);
  return role === 'SecurityGuard' ? (
    <Gate />
  ) : (
    <ForbiddenState description="此页面仅供门岗保安使用。" />
  );
}

function Gate() {
  const [meal, setMeal] = useState<Meal>(() => defaultMeal());
  const [tab, setTab] = useState<Tab>('pending');
  const [query, setQuery] = useState('');
  const [today, setToday] = useState<Today | null>(null);
  const [loading, setLoading] = useState(true);
  const [readError, setReadError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [forbidden, setForbidden] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const submitting = useRef(false);
  const sequence = useRef({ value: 0 });
  const initialized = useRef(false);

  const refresh = useCallback(async () => {
    if (forbidden) return;
    const request = ++sequence.current.value;
    if (!navigator.onLine) {
      setOnline(false);
      setToday(null);
      setLoading(false);
      setReadError('当前离线，请连接网络后刷新核对。');
      return;
    }
    setLoading(true);
    try {
      const { data } = await api.get<Today>('/takeout/today', { params: { meal } });
      if (request !== sequence.current.value) return;
      // 首次只借当前餐次读取学校时区，再按学校时刻选择默认餐次。
      if (!initialized.current) {
        initialized.current = true;
        const schoolMeal = defaultMeal(new Date(), data.timeZone);
        if (schoolMeal !== meal) {
          setMeal(schoolMeal);
          return;
        }
      }
      setToday(data);
      setReadError('');
      setOnline(navigator.onLine);
    } catch (error) {
      if (request !== sequence.current.value) return;
      const detail = apiError(error);
      setToday(null);
      if (detail.status === 403) setForbidden(true);
      else
        setReadError(
          !detail.status
            ? '网络请求失败，请检查连接并刷新核对。'
            : `${detail.message}${detail.requestId ? `（错误代码：${detail.requestId}）` : ''}`,
        );
    } finally {
      if (request === sequence.current.value) setLoading(false);
    }
  }, [meal, forbidden]);

  useEffect(() => {
    const requests = sequence.current;
    void refresh();
    const timer = window.setInterval(() => {
      if (!document.hidden && !submitting.current) void refresh();
    }, 30_000);
    const visible = () => {
      if (!document.hidden && !submitting.current) void refresh();
    };
    const reconnect = () => {
      setOnline(true);
      void refresh();
    };
    const disconnect = () => {
      ++sequence.current.value;
      setOnline(false);
      setToday(null);
      setLoading(false);
      setReadError('当前离线，请连接网络后刷新核对。');
    };
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', disconnect);
    return () => {
      ++requests.value;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', disconnect);
    };
  }, [refresh]);

  const blocked = busy || loading || unknown || !online || !today || !!readError;
  const chooseMeal = (next: Meal) => {
    if (next === meal || submitting.current) return;
    initialized.current = true;
    ++sequence.current.value;
    setToday(null);
    setAction(null);
    setMeal(next);
  };
  const submit = async () => {
    if (submitting.current || !action || unknown) return;
    if (!navigator.onLine) {
      setFeedback('当前离线，未提交领取操作，请连接网络后刷新核对。');
      setAction(null);
      await refresh();
      return;
    }
    if (blocked || action.date !== today?.date) {
      setAction(null);
      setFeedback('名单已变化，请刷新后重新核对。');
      await refresh();
      return;
    }
    submitting.current = true;
    setBusy(true);
    setFeedback('');
    try {
      const headers = { 'Idempotency-Key': idempotencyKey() };
      if (action.kind === 'pending') {
        await api.post(
          '/takeout/pickups',
          { studentId: action.student.studentId, meal },
          { headers },
        );
      } else {
        await api.post(`/takeout/pickups/${action.student.pickupId}/void`, {}, { headers });
      }
      // 重复确认同样返回当前已领取投影，统一刷新，以后端状态为准。
      setTab(action.kind === 'pending' ? 'confirmed' : 'pending');
      setFeedback(
        action.kind === 'pending'
          ? '已确认领取，正在核对最新名单。'
          : '已撤销确认，正在核对最新名单。',
      );
    } catch (error) {
      const detail = apiError(error);
      if (detail.status === 403) {
        setForbidden(true);
        setToday(null);
      } else if (unknownWrite(error)) {
        setUnknown(true);
        setFeedback('结果未知，请刷新核对。请先核对待领取和已领取名单，再恢复操作。');
      } else if (detail.status === 409)
        setFeedback('学生已不符合条件或领取状态已变化，请核对刷新后的名单。');
      else setFeedback(detail.message);
    } finally {
      setAction(null);
      await refresh();
      submitting.current = false;
      setBusy(false);
    }
  };

  if (forbidden)
    return (
      <ForbiddenState
        description="当前账号无门岗访问权限，请联系管理员。"
        backHref="/login"
        backLabel="返回登录"
      />
    );
  const rows = today?.[tab] ?? [];
  const filtered = rows.filter((row) =>
    row.studentName.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
  );
  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-gray-900">外卖领取</h1>
        <button
          type="button"
          disabled={busy || loading}
          onClick={() => void refresh()}
          className={`${control} border border-gray-300 bg-white text-gray-700`}
        >
          {loading ? '刷新中…' : '刷新核对'}
        </button>
      </header>
      <div
        aria-label="餐次"
        className="grid grid-cols-3 gap-1 rounded-xl border border-gray-200 bg-white p-1"
      >
        {mealOptions.map((item) => (
          <button
            key={item.value}
            type="button"
            aria-pressed={meal === item.value}
            disabled={busy}
            onClick={() => chooseMeal(item.value)}
            className={`${control} ${meal === item.value ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {readError && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-danger"
        >
          {readError}
        </p>
      )}
      {feedback && (
        <div
          role={unknown ? 'alert' : 'status'}
          className="space-y-3 rounded-lg border border-primary/20 bg-primary/5 p-4 text-sm text-gray-800"
        >
          <p>{feedback}</p>
          {unknown && (
            <button
              type="button"
              disabled={!today || loading || !online || busy}
              onClick={() => {
                setUnknown(false);
                setFeedback('已核对最新名单，可继续操作。');
              }}
              className={`${control} border border-gray-300 bg-white`}
            >
              已核对，恢复操作
            </button>
          )}
        </div>
      )}
      <div
        role="tablist"
        aria-label="领取状态"
        className="grid grid-cols-2 border-b border-gray-200"
      >
        {(['pending', 'confirmed'] as const).map((value) => (
          <button
            key={value}
            id={`gate-${value}`}
            role="tab"
            type="button"
            aria-selected={tab === value}
            aria-controls="gate-list"
            onClick={() => setTab(value)}
            className={`${control} rounded-none border-b-2 ${tab === value ? 'border-primary text-primary' : 'border-transparent text-gray-500'}`}
          >
            {value === 'pending' ? '待领取' : '已领取'}（{today ? today[value].length : '—'}）
          </button>
        ))}
      </div>
      <div>
        <label htmlFor="gate-search" className="mb-1 block text-sm font-medium text-gray-700">
          搜索学生姓名
        </label>
        <input
          id="gate-search"
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="输入姓名快速查找"
          className="min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>
      <section id="gate-list" role="tabpanel" aria-labelledby={`gate-${tab}`} aria-busy={loading}>
        {loading && !today ? (
          <div role="status" className="py-12 text-center text-gray-500">
            正在加载门岗名单…
          </div>
        ) : !today ? (
          <EmptyState
            title="名单暂不可用"
            description="请检查连接后刷新核对，当前无法确认或撤销领取。"
          />
        ) : !filtered.length ? (
          <EmptyState
            title={
              query.trim()
                ? '没有匹配的学生'
                : tab === 'pending'
                  ? '当前餐次暂无待领取学生'
                  : '当前餐次暂无已领取记录'
            }
            action={
              query.trim() ? (
                <button
                  type="button"
                  className={`${control} text-primary`}
                  onClick={() => setQuery('')}
                >
                  清除搜索
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {filtered.map((student) => (
              <article
                key={student.studentId}
                aria-label={student.studentName}
                className="min-w-0 rounded-xl border border-gray-200 bg-white shadow-sm"
              >
                <button
                  type="button"
                  aria-label={
                    tab === 'pending'
                      ? `确认${student.studentName}领取`
                      : `撤销${student.studentName}确认`
                  }
                  aria-haspopup="dialog"
                  disabled={blocked || (tab === 'confirmed' && !student.pickupId)}
                  onClick={() => setAction({ student, kind: tab, date: today.date })}
                  className="flex h-full w-full flex-col overflow-hidden rounded-xl text-center hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <TakeoutAvatar name={student.studentName} large />
                  <span className="w-full break-words px-2 py-2.5 text-sm font-semibold text-gray-900 sm:text-base">
                    {student.homeroomClassName || '未分行政班'}*{student.studentName}
                  </span>
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
      {action && (
        <TakeoutDialog
          title={action.kind === 'pending' ? '确认领取' : '撤销确认'}
          busy={busy}
          onClose={() => setAction(null)}
        >
          <div className="space-y-4 p-5">
            <p className="font-medium text-gray-900">{action.student.studentName}</p>
            {action.kind === 'confirmed' && (
              <p className="text-sm text-gray-600">
                确认人：{action.student.confirmedByName || '—'}
                {action.student.confirmedAt && (
                  <>
                    {' '}
                    ·{' '}
                    <time dateTime={action.student.confirmedAt}>
                      {new Intl.DateTimeFormat('zh-CN', {
                        timeZone: today?.timeZone,
                        hour: '2-digit',
                        minute: '2-digit',
                        hourCycle: 'h23',
                      }).format(new Date(action.student.confirmedAt))}
                    </time>
                  </>
                )}
              </p>
            )}
            <p className="text-sm text-gray-600">
              {action.kind === 'pending'
                ? '确认该学生已经领取外卖吗？'
                : '确认撤销该学生今天本餐次的领取确认吗？'}
            </p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setAction(null)}
                className={`${control} border border-gray-300`}
              >
                取消
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void submit()}
                className={`${control} bg-primary text-white`}
              >
                {busy ? '提交中…' : action.kind === 'pending' ? '确认领取' : '确认撤销'}
              </button>
            </div>
          </div>
        </TakeoutDialog>
      )}
    </div>
  );
}
