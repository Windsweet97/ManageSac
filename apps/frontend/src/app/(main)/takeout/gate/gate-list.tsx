import { demoName, useTranslation } from '@/lib/language';
import { memo, useMemo, useState } from 'react';
import { IconArrowBackUp, IconCircleCheck } from '@tabler/icons-react';
import { schoolTime, type Today } from 'shared';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { Button } from '@/components/ui/Button';
import { TakeoutAvatar } from '../takeout-avatar';
import type { PickupAction, Tab } from './pickup-dialog';

const PAGE_SIZE = 48;

interface Props {
  today: Today;
  tab: Tab;
  query: string;
  disabled: boolean;
  onSelect: (action: PickupAction) => void;
  onClear: () => void;
}

export const GateList = memo(function GateList({
  today,
  tab,
  query,
  disabled,
  onSelect,
  onClear,
}: Props) {
  const t = useTranslation();

  const [requested, setPage] = useState(1);
  const term = query
    .trim()
    .toLowerCase()
    .replace(/^demo student(?= |$)/, '示例学生');
  const pending = tab === 'pending';
  const rows = today[tab];
  const filtered = useMemo(
    () => (term ? rows.filter((row) => row.studentName.toLowerCase().includes(term)) : rows),
    [rows, term],
  );
  const page = Math.min(requested, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  if (!filtered.length)
    return (
      <EmptyState
        title={t(
          term ? '没有匹配的学生' : pending ? '当前餐次暂无待领取学生' : '当前餐次暂无已领取记录',
        )}
        action={
          term && (
            <Button variant="secondary" onClick={onClear}>
              {t('清除搜索')}
            </Button>
          )
        }
      />
    );
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
        {filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((student) => (
          <article
            key={student.studentId}
            aria-label={demoName(student.studentName, t)}
            className="panel"
          >
            <button
              type="button"
              aria-label={t(
                pending
                  ? '确认' + student.studentName + '领取'
                  : '撤销' + student.studentName + '确认',
              )}
              aria-haspopup="dialog"
              disabled={disabled || (!pending && !student.pickupId)}
              onClick={() =>
                onSelect({
                  student,
                  kind: tab,
                  date: today.date,
                  meal: today.meal,
                  timeZone: today.timeZone,
                })
              }
              className="group flex h-full w-full items-center justify-between gap-4 rounded-2xl p-4 text-left sm:flex-col sm:items-start enabled:hover:bg-neutral-50 disabled:opacity-60 sm:p-5"
            >
              <span className="flex w-full min-w-0 items-center gap-3 sm:gap-4">
                <TakeoutAvatar name={demoName(student.studentName, t)} large />
                <span className="min-w-0 flex-1 break-words">
                  <span className="block text-base font-semibold sm:text-lg">
                    {demoName(student.studentName, t)}
                  </span>
                  <span className="mt-1 block text-sm text-muted">
                    {t(student.homeroomClassName || '未分班')}
                  </span>
                </span>
              </span>
              <span className="flex shrink-0 flex-col items-end justify-between gap-1 text-sm sm:w-full sm:flex-row sm:items-center sm:gap-2 sm:border-t sm:border-line sm:pt-3">
                {pending ? (
                  <span className="inline-flex items-center gap-2 font-medium text-primary">
                    <IconCircleCheck size={18} aria-hidden />
                    {t('确认领取')}
                  </span>
                ) : (
                  <>
                    <span className="text-success">
                      {student.confirmedAt && schoolTime(student.confirmedAt, today.timeZone)}{' '}
                      {t('已领取')}
                    </span>
                    <span className="inline-flex items-center gap-1 text-muted group-hover:text-danger">
                      <IconArrowBackUp size={16} aria-hidden />
                      {t('撤销')}
                    </span>
                  </>
                )}
              </span>
            </button>
          </article>
        ))}
      </div>
      <Pagination
        page={page}
        total={filtered.length}
        size={PAGE_SIZE}
        onChange={(next) => {
          setPage(next);
          window.scrollTo({ top: 0 });
        }}
      />
    </>
  );
});
