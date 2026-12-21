'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { TakeoutDialog } from './takeout-dialog';
import {
  apiError,
  idempotencyKey,
  mealOptions,
  rulePayload,
  schoolDate,
  typeOptions,
  unknownWrite,
  validateRule,
  weekdayOptions,
  type AcademicYear,
  type FormErrors,
  type RuleForm,
  type RuleType,
  type Student,
} from './takeout';

export function PermissionForm({
  students,
  today,
  timeZone,
  onClose,
  onSuccess,
  onUnknown,
  onForbidden,
}: {
  students: Student[];
  today: string;
  timeZone: string;
  onClose: () => void;
  onSuccess: () => void;
  onUnknown: (message: string) => void;
  onForbidden: () => void;
}) {
  const [form, setForm] = useState<RuleForm>({
    type: 'SINGLE_DAY',
    startDate: today,
    endDate: '',
    weekdays: [],
    meals: [],
    note: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [yearEnd, setYearEnd] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    async function loadYears() {
      const { data: years } = await api.get<AcademicYear[]>('/takeout/academic-years');
      const current = years.filter(
        (year) =>
          year.isActive &&
          year.status === 'ACTIVE' &&
          schoolDate(year.startDate, timeZone) <= today &&
          schoolDate(year.endDate, timeZone) >= today,
      );
      if (active) {
        if (current.length !== 1) setLoadError('当前有效学年未唯一确定，请联系管理员');
        else setYearEnd(schoolDate(current[0].endDate, timeZone));
      }
    }
    void loadYears()
      .catch((error) => {
        if (active) {
          if (apiError(error).status === 403) onForbidden();
          else setLoadError(apiError(error).message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [today, timeZone, revision, onForbidden]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (inFlight.current || loading || loadError || !yearEnd) return;
    const validation = validateRule(form, today, yearEnd);
    setErrors(validation);
    setServerError('');
    if (Object.keys(validation).length) return;
    inFlight.current = true;
    setBusy(true);
    try {
      await api.post(
        '/takeout/permissions',
        rulePayload(
          form,
          students.map((student) => student.studentId),
        ),
        { headers: { 'Idempotency-Key': idempotencyKey() } },
      );
      onSuccess();
    } catch (error) {
      if (unknownWrite(error)) onUnknown(apiError(error).message);
      else if (apiError(error).status === 403) onForbidden();
      else setServerError(apiError(error).message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  // 已显示的错误在用户修正后立即消失；只收窄、不新增错误，避免未提交时提前报错。
  useEffect(() => {
    if (!yearEnd) return;
    setErrors((previous) => {
      const keys = Object.keys(previous) as (keyof FormErrors)[];
      if (!keys.length) return previous;
      const current = validateRule(form, today, yearEnd);
      const next: FormErrors = {};
      for (const key of keys) if (current[key]) next[key] = current[key];
      return Object.keys(next).length === keys.length &&
        keys.every((key) => next[key] === previous[key])
        ? previous
        : next;
    });
  }, [form, today, yearEnd]);
  function changeType(type: RuleType) {
    setForm((previous) => ({ ...previous, type, endDate: '', weekdays: [] }));
    setErrors({});
  }
  return (
    <TakeoutDialog title="设置外卖权限" drawer busy={busy} onClose={onClose}>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={submit} noValidate>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          <div className="rounded-lg bg-gray-50 p-3 text-sm">
            <p className="font-medium">已选择 {students.length} 名学生</p>
            <p className="mt-1 break-words text-gray-600">
              {students.map((student) => student.studentName).join('、')}
            </p>
          </div>
          {loading ? (
            <div aria-label="正在读取学年">
              <SkeletonLoader count={3} />
            </div>
          ) : loadError ? (
            <div role="alert" className="space-y-3 text-sm text-danger">
              <p>{loadError}</p>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setRevision((value) => value + 1)}
              >
                重试读取学年
              </Button>
            </div>
          ) : (
            <>
              <p className="text-xs text-gray-500">
                学校日期：{today} · 学年结束日：{yearEnd}
              </p>
              <fieldset disabled={busy} className="min-w-0 space-y-5">
                <Select
                  label="规则类型 *"
                  value={form.type}
                  error={errors.type}
                  options={[...typeOptions]}
                  onChange={(event) => changeType(event.target.value as RuleType)}
                />
                <Input
                  label="开始日期 *"
                  type="date"
                  min={today}
                  max={yearEnd}
                  required
                  value={form.startDate}
                  error={errors.startDate}
                  onChange={(event) => setForm({ ...form, startDate: event.target.value })}
                />
                {['DATE_RANGE', 'WEEKLY'].includes(form.type) && (
                  <Input
                    label={form.type === 'DATE_RANGE' ? '结束日期 *' : '结束日期'}
                    type="date"
                    min={form.startDate || today}
                    max={yearEnd}
                    required={form.type === 'DATE_RANGE'}
                    value={form.endDate}
                    error={errors.endDate}
                    helperText={form.type === 'WEEKLY' ? '留空表示至当前学年结束' : undefined}
                    onChange={(event) => setForm({ ...form, endDate: event.target.value })}
                  />
                )}
                {form.type === 'LONG_TERM' && (
                  <p className="rounded-md bg-blue-50 p-3 text-sm text-blue-800">
                    至当前学年结束（{yearEnd}）
                  </p>
                )}
                {form.type === 'WEEKLY' && (
                  <fieldset
                    aria-describedby={errors.weekdays ? 'weekdays-error' : undefined}
                    className="min-w-0"
                  >
                    <legend className="mb-2 text-sm text-gray-600">星期 *（可多选）</legend>
                    <div className="grid grid-cols-4 gap-2">
                      {weekdayOptions.map((item) => (
                        <label
                          key={item.value}
                          className="flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-md border border-gray-200 px-1 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                        >
                          <input
                            type="checkbox"
                            aria-label={`星期${item.label}`}
                            checked={form.weekdays.includes(item.value)}
                            onChange={(event) =>
                              setForm({
                                ...form,
                                weekdays: event.target.checked
                                  ? [...form.weekdays, item.value]
                                  : form.weekdays.filter((value) => value !== item.value),
                              })
                            }
                          />
                          {item.label}
                        </label>
                      ))}
                    </div>
                    {errors.weekdays && (
                      <p id="weekdays-error" role="alert" className="mt-1 text-xs text-danger">
                        {errors.weekdays}
                      </p>
                    )}
                  </fieldset>
                )}
                <fieldset aria-describedby={errors.meals ? 'meals-error' : undefined}>
                  <legend className="mb-2 text-sm text-gray-600">餐次 *（至少一个）</legend>
                  <div className="grid grid-cols-3 gap-2">
                    {mealOptions.map((item) => (
                      <label
                        key={item.value}
                        className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-gray-200 text-sm has-[:checked]:border-primary has-[:checked]:bg-primary/5"
                      >
                        <input
                          type="checkbox"
                          checked={form.meals.includes(item.value)}
                          onChange={(event) =>
                            setForm({
                              ...form,
                              meals: event.target.checked
                                ? [...form.meals, item.value]
                                : form.meals.filter((value) => value !== item.value),
                            })
                          }
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>
                  {errors.meals && (
                    <p id="meals-error" role="alert" className="mt-1 text-xs text-danger">
                      {errors.meals}
                    </p>
                  )}
                </fieldset>
                <div>
                  <label htmlFor="takeout-note" className="mb-2 block text-sm text-gray-600">
                    备注
                  </label>
                  <textarea
                    id="takeout-note"
                    maxLength={200}
                    rows={3}
                    value={form.note}
                    onChange={(event) => setForm({ ...form, note: event.target.value })}
                    aria-invalid={!!errors.note}
                    aria-describedby="takeout-note-help"
                    className="w-full rounded-md border border-gray-300 p-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  />
                  <p id="takeout-note-help" className="text-xs text-gray-500">
                    {form.note.length}/200
                  </p>
                  {errors.note && (
                    <p role="alert" className="text-xs text-danger">
                      {errors.note}
                    </p>
                  )}
                </div>
              </fieldset>
              <p className="text-xs leading-5 text-gray-500">
                确认后为以上学生新建相同规则。已有规则会保留；如需修改，请先撤销旧规则。
              </p>
            </>
          )}
          {serverError && (
            <p
              role="alert"
              className="whitespace-pre-wrap break-words rounded-md bg-red-50 p-3 text-sm text-danger"
            >
              {serverError}
            </p>
          )}
        </div>
        <footer className="flex shrink-0 justify-end gap-3 border-t border-gray-200 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>
            取消
          </Button>
          <Button
            type="submit"
            className="min-h-11"
            loading={busy}
            disabled={loading || !!loadError || !yearEnd}
          >
            确认设置
          </Button>
        </footer>
      </form>
    </TakeoutDialog>
  );
}
