'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { IconToolsKitchen2, IconRefresh } from '@tabler/icons-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/store/auth';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { showToast } from '@/components/ui/Toast';
import { TakeoutAvatar } from './takeout-avatar';
import { TakeoutDialog } from './takeout-dialog';
import { PermissionForm } from './permission-form';
import {
  apiError,
  defaultMeal,
  idempotencyKey,
  mealOptions,
  ruleSummary,
  unknownWrite,
  type Meal,
  type Permission,
  type Pickup,
  type Student,
  type Today,
} from './takeout';

function confirmationTime(value: string | null, timeZone: string) {
  return value
    ? new Intl.DateTimeFormat('zh-CN', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).format(new Date(value))
    : '未记录';
}
function RuleRow({
  rule,
  student,
  date,
  disabled,
  onRevoke,
}: {
  rule: Permission;
  student: Student;
  date: string;
  disabled: boolean;
  onRevoke: (rule: Permission, student: Student) => void;
}) {
  const status =
    rule.status === 'REVOKED'
      ? '已撤销'
      : rule.endDate < date
        ? '已到期'
        : rule.startDate > date
          ? '待生效'
          : '有效';
  return (
    <li className="space-y-1 rounded-lg border border-gray-100 bg-gray-50/70 p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 flex-1 break-words">{ruleSummary(rule)}</p>
        <span
          className={
            status === '有效'
              ? 'rounded bg-green-50 px-2 py-0.5 text-xs text-green-800'
              : 'rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600'
          }
        >
          {status}
        </span>
      </div>
      {rule.type === 'WEEKLY' && <p className="text-xs text-gray-500">{rule.startDate} 起</p>}
      {rule.note && (
        <p className="whitespace-pre-wrap break-words text-xs text-gray-600">备注：{rule.note}</p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <p className="break-words text-xs text-gray-500">
          创建人：{rule.createdByName || '未记录'}
          {rule.status === 'REVOKED' && ` · 撤销人：${rule.revokedByName || '未记录'}`}
        </p>
        {student.manageable && rule.status === 'ACTIVE' && (
          <Button
            variant="ghost"
            className="min-h-11 shrink-0 text-danger"
            disabled={disabled}
            aria-label={`撤销${student.studentName}的${ruleSummary(rule)}`}
            onClick={() => onRevoke(rule, student)}
          >
            撤销
          </Button>
        )}
      </div>
    </li>
  );
}
function PickupGroup({ title, rows, today }: { title: string; rows: Pickup[]; today: Today }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-xl border border-gray-200 bg-white">
      <h2 className="border-b border-gray-100 px-4 py-3 font-semibold">
        {title}{' '}
        <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-sm text-gray-600">
          {rows.length}
        </span>
      </h2>
      {!rows.length ? (
        <p className="px-4 py-10 text-center text-sm text-gray-500">暂无{title}学生</p>
      ) : (
        <ul className="divide-y divide-gray-100">
          {rows.map((row) => (
            <li key={row.studentId} className="flex min-w-0 items-center gap-3 p-4">
              <TakeoutAvatar name={row.studentName} />
              <div className="min-w-0">
                <p className="break-words font-medium">{row.studentName}</p>
                <p className="mt-1 text-xs text-gray-500">{row.homeroomClassName || '未分班'}</p>
                {row.status === 'CONFIRMED' && (
                  <p className="mt-1 break-words text-xs text-gray-600">
                    {confirmationTime(row.confirmedAt, today.timeZone)} · 确认人：
                    {row.confirmedByName || '未记录'}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// 新模块照此编写：页面使用服务端返回的可管理标记控制行级操作。
export default function TakeoutPage() {
  const user = useAuthStore((state) => state.user);
  const allowed = !!user && ['Admin', 'Principal', 'Coordinator', 'Teacher'].includes(user.role);
  const [tab, setTab] = useState<'students' | 'today'>('students');
  const [meal, setMeal] = useState<Meal>(() => defaultMeal());
  const initialMeal = useRef(true);
  const [revision, setRevision] = useState(0);
  const [students, setStudents] = useState<Student[]>([]);
  const [today, setToday] = useState<Today | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ReturnType<typeof apiError> | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [search, setSearch] = useState('');
  const [homeroom, setHomeroom] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [targets, setTargets] = useState<Student[] | null>(null);
  const [revoke, setRevoke] = useState<{ rule: Permission; student: Student } | null>(null);
  const [revokeError, setRevokeError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [unknown, setUnknown] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const verificationRequested = useRef(false);
  const deny = useCallback(() => {
    setForbidden(true);
    setTargets(null);
    setRevoke(null);
    setSelected([]);
  }, []);

  useEffect(() => {
    if (!allowed) return;
    let active = true;
    setLoading(true);
    setError(null);
    setSelected([]);
    void Promise.all([
      api.get<Student[]>('/takeout/students'),
      api.get<Permission[]>('/takeout/permissions'),
      api.get<Today>('/takeout/today', { params: { meal } }),
    ])
      .then(([list, permissions, daily]) => {
        if (!active) return;
        if (initialMeal.current) {
          initialMeal.current = false;
          const effective = defaultMeal(new Date(), daily.data.timeZone);
          if (effective !== meal) {
            setMeal(effective);
            return;
          }
        }
        const names = new Map(permissions.data.map((rule) => [rule.id, rule]));
        // 学生与权限均为服务端范围投影；创建人显示名从现有权限接口补齐。
        setStudents(
          list.data.map((student) => ({
            ...student,
            permissions: [
              ...student.permissions.map((rule) => ({ ...rule, ...names.get(rule.id) })),
              ...permissions.data.filter(
                (rule) => rule.studentId === student.studentId && rule.status === 'REVOKED',
              ),
            ],
          })),
        );
        setToday(daily.data);
        if (verificationRequested.current) {
          setVerified(true);
          verificationRequested.current = false;
        }
      })
      .catch((reason) => {
        if (!active) return;
        if (apiError(reason).status === 403) deny();
        else setError(apiError(reason));
        setStudents([]);
        setToday(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [allowed, user?.id, user?.role, meal, revision, deny]);

  function refresh() {
    setTargets(null);
    setRevoke(null);
    setRevision((value) => value + 1);
  }
  function refreshUnknown() {
    verificationRequested.current = true;
    setVerified(false);
    refresh();
  }
  function onUnknown(message: string) {
    setUnknown(message);
    setVerified(false);
    verificationRequested.current = false;
    setTargets(null);
    setRevoke(null);
    setSelected([]);
  }
  function onCreated() {
    showToast('外卖权限已设置', 'success');
    setSelected([]);
    refresh();
  }
  async function revokeRule() {
    if (!revoke || inFlight.current || unknown) return;
    inFlight.current = true;
    setBusy(true);
    setRevokeError('');
    try {
      await api.post(
        `/takeout/permissions/${revoke.rule.id}/revoke`,
        {},
        { headers: { 'Idempotency-Key': idempotencyKey() } },
      );
      showToast('规则已撤销', 'success');
      refresh();
    } catch (reason) {
      if (unknownWrite(reason)) onUnknown(apiError(reason).message);
      else if (apiError(reason).status === 403) deny();
      else setRevokeError(apiError(reason).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  if (!allowed || forbidden) return <ForbiddenState />;
  const manageable = students.some((student) => student.manageable);
  const classes = [
    ...new Set(students.map((student) => student.homeroomClassName || '未分班')),
  ].sort((a, b) => (a === '未分班' ? 1 : b === '未分班' ? -1 : a.localeCompare(b, 'zh-CN')));
  const visible = students.filter(
    (student) =>
      (!homeroom || (student.homeroomClassName || '未分班') === homeroom) &&
      student.studentName.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const selectable = visible.filter((student) => student.manageable);
  const selectedStudents = students.filter(
    (student) => student.manageable && selected.includes(student.studentId),
  );
  const locked = !!unknown || busy || loading;
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">外卖管理</h1>
          <p className="mt-1 text-sm text-gray-500">按行政班维护外卖权限，查看今日领取情况。</p>
        </div>
        <Button
          variant="secondary"
          disabled={loading || busy || !!targets}
          onClick={unknown ? refreshUnknown : refresh}
        >
          <IconRefresh size={16} />
          刷新
        </Button>
      </header>
      {unknown && (
        <section
          role="alert"
          className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <p className="font-semibold">写入结果未知，请刷新核对名单与规则，避免重复提交。</p>
          <p className="whitespace-pre-wrap break-words">{unknown}</p>
          <p>已暂停设置与撤销操作。核对最新规则后再恢复操作。</p>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" disabled={loading} onClick={refreshUnknown}>
              刷新核对
            </Button>
            {verified && !loading && !error && (
              <Button
                variant="secondary"
                onClick={() => {
                  setUnknown(null);
                  setVerified(false);
                }}
              >
                已核对，恢复操作
              </Button>
            )}
          </div>
        </section>
      )}
      <div role="tablist" aria-label="外卖管理视图" className="flex border-b border-gray-200">
        {[
          { value: 'students', label: '学生名单' },
          { value: 'today', label: '今日领取' },
        ].map((item) => (
          <button
            key={item.value}
            type="button"
            role="tab"
            id={`tab-${item.value}`}
            aria-controls="takeout-panel"
            aria-selected={tab === item.value}
            onClick={() => setTab(item.value as typeof tab)}
            className={`min-h-11 px-5 text-sm font-medium ${tab === item.value ? 'border-b-2 border-primary text-primary' : 'text-gray-500 hover:text-gray-900'}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div id="takeout-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {loading ? (
          <div aria-label="正在加载外卖名单" aria-busy="true">
            <SkeletonLoader variant="card" count={3} />
          </div>
        ) : error ? (
          <ErrorState
            description={error.message}
            requestId={error.requestId}
            onRetry={unknown ? refreshUnknown : refresh}
          />
        ) : !students.length ? (
          <EmptyState
            icon={<IconToolsKitchen2 size={48} />}
            title={user?.role === 'Teacher' ? '当前没有负责的行政班' : '当前范围内暂无学生'}
            description={
              user?.role === 'Teacher'
                ? '仅当前班主任可以设置本班学生的外卖权限。如有疑问，请联系管理员。'
                : '请确认当前学生行政班归属及授权年级范围。'
            }
          />
        ) : (
          today &&
          (tab === 'students' ? (
            <div className="space-y-4">
              {!manageable && (
                <p className="rounded-md bg-blue-50 px-4 py-3 text-sm text-blue-800">
                  当前为只读视图，可查看范围内学生的规则与今日领取。
                </p>
              )}
              <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <Input
                    label="搜索学生"
                    placeholder="输入学生姓名"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </div>
                <div className="sm:w-48">
                  <Select
                    label="行政班"
                    options={[
                      { value: '', label: '全部行政班' },
                      ...classes.map((name) => ({ value: name, label: name })),
                    ]}
                    value={homeroom}
                    onChange={(event) => setHomeroom(event.target.value)}
                  />
                </div>
              </div>
              {manageable && (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex min-h-11 items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      disabled={locked || !selectable.length}
                      checked={
                        !!selectable.length &&
                        selectable.every((student) => selected.includes(student.studentId))
                      }
                      onChange={(event) =>
                        setSelected((previous) =>
                          event.target.checked
                            ? [
                                ...new Set([
                                  ...previous,
                                  ...selectable.map((student) => student.studentId),
                                ]),
                              ]
                            : previous.filter(
                                (id) => !selectable.some((student) => student.studentId === id),
                              ),
                        )
                      }
                    />
                    选择当前筛选内可管理学生
                  </label>
                  <span className="text-sm text-gray-500">已选 {selectedStudents.length} 人</span>
                  <Button
                    className="min-h-11 sm:ml-auto"
                    disabled={locked || !selectedStudents.length}
                    onClick={() => setTargets(selectedStudents)}
                  >
                    设置外卖权限
                  </Button>
                </div>
              )}
              {!visible.length ? (
                <EmptyState
                  title="没有匹配的学生"
                  description="请调整姓名或行政班筛选。"
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setSearch('');
                        setHomeroom('');
                      }}
                    >
                      清除筛选
                    </Button>
                  }
                />
              ) : (
                classes.map((name) => {
                  const group = visible.filter(
                    (student) => (student.homeroomClassName || '未分班') === name,
                  );
                  return (
                    !!group.length && (
                      <section
                        key={name}
                        className="overflow-hidden rounded-xl border border-gray-200 bg-white"
                      >
                        <h2 className="border-b border-gray-200 bg-gray-50 px-4 py-3 text-sm font-semibold">
                          {name}
                          <span className="ml-2 text-xs font-normal text-gray-500">
                            {group.length} 人
                          </span>
                        </h2>
                        <div className="hidden grid-cols-[minmax(180px,1fr)_minmax(0,2fr)] gap-4 border-b border-gray-100 px-4 py-2 text-xs font-semibold text-gray-500 md:grid">
                          <span>学生</span>
                          <span>外卖规则</span>
                        </div>
                        <div className="divide-y divide-gray-100">
                          {group.map((student) => {
                            const active = student.permissions.filter(
                              (rule) => rule.status === 'ACTIVE',
                            );
                            const revoked = student.permissions.filter(
                              (rule) => rule.status === 'REVOKED',
                            );
                            return (
                              <article
                                key={student.studentId}
                                aria-label={student.studentName}
                                className="grid min-w-0 gap-4 p-4 md:grid-cols-[minmax(180px,1fr)_minmax(0,2fr)]"
                              >
                                <div className="flex min-w-0 items-start gap-3">
                                  <div className="flex min-h-11 items-center">
                                    {student.manageable && (
                                      <input
                                        type="checkbox"
                                        className="h-4 w-4"
                                        aria-label={`选择${student.studentName}`}
                                        disabled={locked}
                                        checked={selected.includes(student.studentId)}
                                        onChange={(event) =>
                                          setSelected((previous) =>
                                            event.target.checked
                                              ? [...new Set([...previous, student.studentId])]
                                              : previous.filter((id) => id !== student.studentId),
                                          )
                                        }
                                      />
                                    )}
                                  </div>
                                  <TakeoutAvatar name={student.studentName} />
                                  <div className="min-w-0 flex-1">
                                    <h3 className="break-words text-sm font-medium">
                                      {student.studentName}
                                    </h3>
                                    {student.manageable ? (
                                      <Button
                                        variant="ghost"
                                        className="mt-1 min-h-11 px-0 text-primary"
                                        disabled={locked}
                                        aria-label={`为${student.studentName}设置外卖权限`}
                                        onClick={() => setTargets([student])}
                                      >
                                        快捷设置
                                      </Button>
                                    ) : (
                                      <p className="mt-2 text-xs text-gray-500">只读</p>
                                    )}
                                  </div>
                                </div>
                                <div className="min-w-0 space-y-2">
                                  {active.length ? (
                                    <ul className="space-y-2">
                                      {active.map((rule) => (
                                        <RuleRow
                                          key={rule.id}
                                          rule={rule}
                                          student={student}
                                          date={today.date}
                                          disabled={locked}
                                          onRevoke={(rule, student) => {
                                            setRevoke({ rule, student });
                                            setRevokeError('');
                                          }}
                                        />
                                      ))}
                                    </ul>
                                  ) : (
                                    <p className="py-3 text-sm text-gray-400">暂无有效规则</p>
                                  )}
                                  {!!revoked.length && (
                                    <details>
                                      <summary className="cursor-pointer py-2 text-xs text-gray-500">
                                        已撤销规则（{revoked.length}）
                                      </summary>
                                      <ul className="space-y-2">
                                        {revoked.map((rule) => (
                                          <RuleRow
                                            key={rule.id}
                                            rule={rule}
                                            student={student}
                                            date={today.date}
                                            disabled
                                            onRevoke={() => undefined}
                                          />
                                        ))}
                                      </ul>
                                    </details>
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    )
                  );
                })
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">{today.date}</p>
                  <p className="mt-1 text-xs text-gray-500">
                    学校时区：{today.timeZone} · 仅查看领取情况
                  </p>
                </div>
                <div
                  role="group"
                  aria-label="餐次"
                  className="flex rounded-lg border border-gray-200 bg-white p-1"
                >
                  {mealOptions.map((item) => (
                    <button
                      key={item.value}
                      type="button"
                      aria-pressed={meal === item.value}
                      disabled={busy}
                      onClick={() => {
                        initialMeal.current = false;
                        setMeal(item.value);
                      }}
                      className={`min-h-11 rounded-md px-4 text-sm ${meal === item.value ? 'bg-primary text-white' : 'text-gray-600 hover:bg-gray-50'}`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <PickupGroup title="待领取" rows={today.pending} today={today} />
                <PickupGroup title="已领取" rows={today.confirmed} today={today} />
              </div>
            </div>
          ))
        )}
      </div>
      {targets && today && !unknown && (
        <PermissionForm
          students={targets}
          today={today.date}
          timeZone={today.timeZone}
          onClose={() => setTargets(null)}
          onSuccess={onCreated}
          onUnknown={onUnknown}
          onForbidden={deny}
        />
      )}
      {revoke && (
        <TakeoutDialog
          title="撤销外卖规则"
          busy={busy}
          onClose={() => {
            if (!busy) setRevoke(null);
          }}
        >
          <div className="space-y-3 p-5 text-sm">
            <p>确定撤销 {revoke.student.studentName} 的这条规则吗？</p>
            <p className="rounded-lg bg-gray-50 p-3">{ruleSummary(revoke.rule)}</p>
            <p className="text-gray-500">撤销后不再按此规则允许领取，已确认的领取记录会保留。</p>
            {revokeError && (
              <p role="alert" className="whitespace-pre-wrap break-words text-danger">
                {revokeError}
              </p>
            )}
          </div>
          <footer className="flex justify-end gap-3 border-t border-gray-200 p-4">
            <Button variant="secondary" disabled={busy} onClick={() => setRevoke(null)}>
              取消
            </Button>
            <Button variant="danger" loading={busy} className="min-h-11" onClick={revokeRule}>
              确认撤销
            </Button>
          </footer>
        </TakeoutDialog>
      )}
    </div>
  );
}
