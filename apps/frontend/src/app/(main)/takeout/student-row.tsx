import { demoName, useTranslation } from '@/lib/language';
import { memo, useState } from 'react';
import { IconChevronDown, IconPlus } from '@tabler/icons-react';
import clsx from 'clsx';
import type { Permission, RosterStudent, StudentIdentity } from 'shared';
import { Button } from '@/components/ui/Button';
import { useRead } from '@/lib/use-read';
import { ruleSummary } from './takeout';
import { TakeoutAvatar } from './takeout-avatar';

export type RosterDialog =
  | { kind: 'create'; students: StudentIdentity[] }
  | { kind: 'revoke'; student: StudentIdentity; rule: Permission };

function statusOf(rule: Permission, date: string) {
  if (rule.status === 'REVOKED') return '已撤销';
  if (rule.endDate < date) return '已到期';
  if (rule.startDate > date) return '待生效';
  return '有效';
}

function Rule({
  rule,
  date,
  onRevoke,
  name,
  disabled,
}: {
  rule: Permission;
  date: string;
  onRevoke?: () => void;
  name?: string;
  disabled?: boolean;
}) {
  const t = useTranslation();

  const status = statusOf(rule, date);
  const summary = ruleSummary(rule);
  return (
    <li className="flex items-start justify-between gap-2 text-sm leading-6">
      <div className="min-w-0 space-y-1 break-words">
        <div className="leading-6">
          <span
            className={clsx(
              'mr-2 inline-block rounded-md px-2 py-0.5 align-middle text-xs font-medium leading-5',
              status === '有效' ? 'bg-success-light text-success' : 'bg-neutral-100 text-muted',
            )}
          >
            {t(status)}
          </span>
          <span className="align-middle [text-wrap:pretty]">
            {summary.split(/(\d{4}-\d{2}-\d{2})/).map((part, i) =>
              i % 2 ? (
                <time key={i} className="whitespace-nowrap">
                  {t(part)}
                </time>
              ) : (
                t(part)
              ),
            )}
          </span>
        </div>
        {rule.type === 'WEEKLY' && (
          <p className="text-xs text-muted">
            {rule.startDate} {t('起')}
          </p>
        )}
        {rule.note && (
          <p className="whitespace-pre-wrap text-muted">
            {t('备注：')}
            {rule.note}
          </p>
        )}
        <p className="text-xs leading-5 text-muted">
          {t('创建人：')}
          {t(rule.createdByName || '未记录')}
          {t(rule.status === 'REVOKED' && ' · 撤销人：' + (rule.revokedByName || '未记录'))}
        </p>
      </div>
      {onRevoke && (
        <Button
          variant="destructive"
          size="sm"
          aria-label={t('撤销' + name + '的' + summary)}
          disabled={disabled}
          onClick={onRevoke}
        >
          {t('撤销')}
        </Button>
      )}
    </li>
  );
}

function History({ student, date }: { student: RosterStudent; date: string }) {
  const t = useTranslation();

  const [open, setOpen] = useState(false);
  const path =
    '/takeout/permissions?status=REVOKED&studentId=' + encodeURIComponent(student.studentId);
  const { data, error, loading, reload } = useRead<Permission[]>(open ? path : null);
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="inline-flex min-h-11 items-center gap-1 text-xs text-muted hover:text-primary md:min-h-8"
      >
        {t('已撤销规则（')}
        {student.revokedCount}）
        <IconChevronDown size={14} className={open ? 'rotate-180' : ''} aria-hidden />
      </button>
      {open && (
        <div className="text-sm">
          {loading && (
            <p role="status" className="text-muted">
              {t('正在读取历史…')}
            </p>
          )}
          {error && (
            <p role="alert" className="text-danger">
              {t(error.status === 403 ? '无权读取该学生的历史。' : error.message)}
              <Button variant="link" size="sm" onClick={reload}>
                {t('重试')}
              </Button>
            </p>
          )}
          {data && (
            <ul className="space-y-4 pt-2">
              {data.map((rule) => (
                <Rule key={rule.id} rule={rule} date={date} />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

interface RowProps {
  student: RosterStudent;
  date: string;
  selected: boolean;
  locked: boolean;
  onSelect: (student: RosterStudent, selected: boolean) => void;
  onOpen: (dialog: RosterDialog) => void;
}

export const StudentRow = memo(function StudentRow({
  student,
  date,
  selected,
  locked,
  onSelect,
  onOpen,
}: RowProps) {
  const t = useTranslation();

  const { studentName, manageable, permissions } = student;
  const [expanded, setExpanded] = useState(false);
  const more = student.activeCount - permissions.length;
  const path =
    '/takeout/permissions?status=ACTIVE&studentId=' + encodeURIComponent(student.studentId);
  const detail = useRead<Permission[]>(expanded ? path : null);
  const visible = detail.data ?? permissions;
  return (
    <article
      aria-label={demoName(studentName, t)}
      className={clsx(
        'grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:grid-cols-[minmax(184px,1fr)_minmax(0,2fr)_auto]',
        selected ? 'bg-primary-light/50' : 'hover:bg-neutral-50/60',
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {manageable && (
          <label className="-mx-2 grid min-h-11 min-w-11 cursor-pointer place-items-center">
            <input
              type="checkbox"
              checked={selected}
              disabled={locked}
              aria-label={t('选择' + studentName)}
              onChange={(event) => onSelect(student, event.target.checked)}
            />
          </label>
        )}
        <TakeoutAvatar name={demoName(studentName, t)} />
        <h3 className="min-w-0 break-words text-sm font-medium">{demoName(studentName, t)}</h3>
      </div>
      <div className="col-span-2 row-start-2 min-w-0 lg:col-span-1 lg:col-start-2 lg:row-start-1">
        {visible.length ? (
          <ul className="space-y-4">
            {visible.map((rule) => (
              <Rule
                key={rule.id}
                rule={rule}
                date={date}
                name={demoName(studentName, t)}
                disabled={locked}
                onRevoke={manageable ? () => onOpen({ kind: 'revoke', student, rule }) : undefined}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">{t('暂无有效规则')}</p>
        )}
        {detail.loading && (
          <p role="status" className="py-2 text-sm text-muted">
            {t('正在读取全部规则…')}
          </p>
        )}
        {detail.error && (
          <p role="alert" className="text-sm text-danger">
            {t(detail.error.status === 403 ? '无权读取该学生的规则。' : detail.error.message)}
            <Button variant="link" size="sm" onClick={detail.reload}>
              {t('重试')}
            </Button>
          </p>
        )}
        {more > 0 && (
          <button
            type="button"
            aria-expanded={expanded}
            className="text-link min-h-11 text-sm"
            onClick={() => setExpanded(!expanded)}
          >
            {t(expanded ? '收起规则' : '再看 ' + more + ' 条规则')}
          </button>
        )}
        {!!student.revokedCount && <History student={student} date={date} />}
      </div>
      {manageable && (
        <Button
          variant="link"
          size="sm"
          disabled={locked}
          className="col-start-2 row-start-1 lg:col-start-3"
          aria-label={t('为' + studentName + '设置外卖权限')}
          onClick={() => onOpen({ kind: 'create', students: [student] })}
        >
          <IconPlus size={16} aria-hidden />
          {t('设置')}
        </Button>
      )}
    </article>
  );
});
