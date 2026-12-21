'use client';
import { demoName, useTranslation } from '@/lib/language';

import { useState, type FormEvent } from 'react';
import {
  MAX_NOTE_LENGTH,
  mealOptions,
  schoolDate,
  typeOptions,
  validateRule,
  weekdayOptions,
  type AcademicYear,
  type RuleForm,
  type RuleType,
  type StudentIdentity,
} from 'shared';
import { useRead } from '@/lib/use-read';
import { useCommand } from '@/lib/use-command';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogFooter } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { rulePayload } from './takeout';

export interface WriteCallbacks {
  onClose: () => void;
  onSuccess: () => void;
  onUnknown: (message: string) => void;
  onForbidden: () => void;
}

interface PermissionFormProps extends WriteCallbacks {
  students: StudentIdentity[];
  today: string;
  timeZone: string;
}

interface OptionsProps<T extends string> {
  label: string;
  options: readonly { value: T; label: string }[];
  values: T[];
  error?: string;
  onChange: (values: T[]) => void;
  weekdays?: boolean;
}

function Options<T extends string>({
  label,
  options,
  values,
  error,
  onChange,
  weekdays,
}: OptionsProps<T>) {
  const t = useTranslation();

  const errorId = weekdays ? 'weekdays-error' : 'meals-error';
  return (
    <fieldset aria-describedby={error ? errorId : undefined} className="min-w-0">
      <legend className="mb-2 text-sm font-medium">{t(label)}</legend>
      <div
        className={
          weekdays
            ? 'grid grid-cols-4 gap-2 min-[372px]:grid-cols-7 min-[372px]:gap-1 min-[440px]:gap-2'
            : 'grid grid-cols-3 gap-2'
        }
      >
        {options.map(({ value, label }) => (
          <label
            key={value}
            className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg bg-neutral-100 text-sm font-medium hover:bg-neutral-200 has-[:checked]:bg-primary-light has-[:checked]:text-primary-dark has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary"
          >
            <input
              type="checkbox"
              className={weekdays ? 'sr-only' : undefined}
              aria-label={t(weekdays ? '星期' + label : undefined)}
              checked={values.includes(value)}
              onChange={(event) =>
                onChange(
                  event.target.checked ? [...values, value] : values.filter((v) => v !== value),
                )
              }
            />
            {t(label)}
          </label>
        ))}
      </div>
      {error && (
        <p id={errorId} role="alert" className="mt-2 text-sm text-danger">
          {t(error)}
        </p>
      )}
    </fieldset>
  );
}

export function PermissionForm({
  students,
  today,
  timeZone,
  onClose,
  onSuccess,
  onUnknown,
  onForbidden,
}: PermissionFormProps) {
  const t = useTranslation();

  const [form, setForm] = useState<RuleForm>({
    type: 'SINGLE_DAY',
    startDate: today,
    endDate: '',
    weekdays: [],
    meals: [],
    note: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState('');
  const { busy, submit } = useCommand();
  const { data, error, loading, reload } = useRead<AcademicYear[]>('/takeout/academic-years');
  const years = data?.filter(
    (year) =>
      year.isActive &&
      year.status === 'ACTIVE' &&
      schoolDate(year.startDate, timeZone) <= today &&
      schoolDate(year.endDate, timeZone) >= today,
  );
  const yearEnd = years?.length === 1 ? schoolDate(years[0].endDate, timeZone) : '';
  const errors = submitted && yearEnd ? validateRule(form, today, yearEnd) : {};
  const names = students.map(({ studentName }) => demoName(studentName, t)).join(t('、'));

  function change(patch: Partial<RuleForm>) {
    setForm((previous) => ({ ...previous, ...patch }));
    setServerError('');
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !yearEnd) return;
    setSubmitted(true);
    const validation = validateRule(form, today, yearEnd);
    if (Object.keys(validation).length) {
      const invalid = event.currentTarget;
      requestAnimationFrame(() =>
        invalid
          .querySelector<HTMLElement>('[aria-invalid=true],fieldset[aria-describedby] input')
          ?.focus(),
      );
      return;
    }
    if (!navigator.onLine) return setServerError('当前离线，未提交设置。请联网后重试。');
    const result = await submit(
      '/takeout/permissions',
      rulePayload(
        form,
        students.map(({ studentId }) => studentId),
      ),
    );
    if (!result) return;
    if (result.kind === 'ok') return onSuccess();
    if (result.kind === 'unknown') return onUnknown(result.error.message);
    if (result.error.status === 403) return onForbidden();
    setServerError(result.error.message);
  }

  return (
    <Dialog title={t('设置外卖权限')} placement="right" busy={busy} onClose={onClose}>
      <form className="flex min-h-0 flex-1 flex-col" onSubmit={save} noValidate>
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4 sm:p-6">
          <div className="rounded-xl bg-neutral-50 p-4 text-sm">
            <p className="font-medium">
              {t('已选择')} {students.length} {t('名学生')}
            </p>
            {students.length > 8 ? (
              <details className="mt-2 text-muted">
                <summary className="cursor-pointer">{t('查看名单')}</summary>
                <p className="mt-2 max-h-36 overflow-y-auto break-words leading-6">{names}</p>
              </details>
            ) : (
              <p className="mt-2 break-words text-muted">{names}</p>
            )}
          </div>
          {loading ? (
            <SkeletonLoader label={t('正在读取学年')} count={3} />
          ) : !yearEnd ? (
            <div role="alert" className="space-y-4 text-sm text-danger">
              <p>
                {t(
                  error?.status === 403
                    ? '无权读取学年信息。'
                    : (error?.message ?? '当前有效学年未唯一确定，请联系管理员'),
                )}
              </p>
              <Button variant="secondary" onClick={error?.status === 403 ? onForbidden : reload}>
                {t(error?.status === 403 ? '返回' : '重试读取学年')}
              </Button>
            </div>
          ) : (
            <>
              <p className="text-sm text-muted">
                <span className="inline-block">
                  {t('学校日期：')}
                  {today}
                </span>
                {' · '}
                <span className="inline-block">
                  {t('学年结束日：')}
                  {yearEnd}
                </span>
              </p>
              <fieldset disabled={busy} className="min-w-0 space-y-6">
                <Select
                  label={t('规则类型 *')}
                  value={form.type}
                  required
                  error={errors.type}
                  options={typeOptions}
                  onChange={(event) => {
                    setSubmitted(false);
                    change({ type: event.target.value as RuleType, endDate: '', weekdays: [] });
                  }}
                />
                <div className="grid gap-4 sm:grid-flow-col sm:auto-cols-fr">
                  <Input
                    label={t('开始日期 *')}
                    type="date"
                    min={today}
                    max={yearEnd}
                    required
                    value={form.startDate}
                    error={errors.startDate}
                    onChange={(event) => change({ startDate: event.target.value })}
                  />
                  {['DATE_RANGE', 'WEEKLY'].includes(form.type) && (
                    <Input
                      label={t(form.type === 'DATE_RANGE' ? '结束日期 *' : '结束日期')}
                      type="date"
                      min={form.startDate || today}
                      max={yearEnd}
                      required={form.type === 'DATE_RANGE'}
                      value={form.endDate}
                      error={errors.endDate}
                      helperText={form.type === 'WEEKLY' ? '留空则持续到本学年结束' : undefined}
                      onChange={(event) => change({ endDate: event.target.value })}
                    />
                  )}
                </div>
                {form.type === 'LONG_TERM' && (
                  <p className="text-sm text-muted">
                    {t('至当前学年结束（')}
                    {yearEnd}）
                  </p>
                )}
                {form.type === 'WEEKLY' && (
                  <Options
                    weekdays
                    label={t('星期 *（可多选）')}
                    options={weekdayOptions}
                    values={form.weekdays}
                    error={errors.weekdays}
                    onChange={(weekdays) => change({ weekdays })}
                  />
                )}
                <Options
                  label={t('餐次 *（至少一个）')}
                  options={mealOptions}
                  values={form.meals}
                  error={errors.meals}
                  onChange={(meals) => change({ meals })}
                />
                <div>
                  <div className="mb-2 flex justify-between">
                    <label htmlFor="takeout-note" className="text-sm font-medium">
                      {t('备注')}
                    </label>
                    <span id="note-length" className="text-xs text-muted">
                      {form.note.length}/{MAX_NOTE_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="takeout-note"
                    maxLength={MAX_NOTE_LENGTH}
                    rows={3}
                    value={form.note}
                    onChange={(event) => change({ note: event.target.value })}
                    aria-invalid={!!errors.note}
                    aria-describedby="note-length"
                    className="field resize-y"
                  />
                  {errors.note && (
                    <p role="alert" className="text-sm text-danger">
                      {t(errors.note)}
                    </p>
                  )}
                </div>
              </fieldset>
              <p className="text-sm leading-6 text-muted">
                {t('新规则对所选学生同时生效。已有规则会保留，如需修改请先撤销旧规则。')}
              </p>
            </>
          )}
          {serverError && (
            <p role="alert" className="notice break-words bg-danger-light text-danger">
              {t(serverError)}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="secondary" disabled={busy} onClick={onClose}>
            {t('取消')}
          </Button>
          <Button type="submit" loading={busy} disabled={!yearEnd}>
            {t('确认设置')}
          </Button>
        </DialogFooter>
      </form>
    </Dialog>
  );
}
