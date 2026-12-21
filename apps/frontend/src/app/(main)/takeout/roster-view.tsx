'use client';
import { useTranslation } from '@/lib/language';

import { useCallback, useMemo, useState } from 'react';
import { IconAlertTriangle, IconPlus, IconRefresh, IconSchool } from '@tabler/icons-react';
import {
  MAX_STUDENTS,
  ROSTER_PAGE_SIZE,
  type Roster,
  type RosterStudent,
  type StudentIdentity,
} from 'shared';
import { useAuthStore } from '@/store/auth';
import { useRead } from '@/lib/use-read';
import { withQuery } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ForbiddenState } from '@/components/ui/ForbiddenState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Pagination } from '@/components/ui/Pagination';
import { Search } from '@/components/ui/Search';
import { Select } from '@/components/ui/Select';
import { SkeletonLoader } from '@/components/ui/SkeletonLoader';
import { showToast } from '@/components/ui/Toast';
import { type RosterDialog, StudentRow } from './student-row';
import { RevokeDialog } from './revoke-dialog';
import { PermissionForm } from './permission-form';

interface RosterProps {
  unknown: string;
  setUnknown: (message: string) => void;
  onForbidden: () => void;
}

function byClass(students: RosterStudent[]) {
  const groups = new Map<string, { id: string; name: string; students: RosterStudent[] }>();
  for (const student of students) {
    const id = student.homeroomClassId ?? 'unassigned';
    const name = student.homeroomClassName || '未分班';
    const group = groups.get(id);
    if (group) group.students.push(student);
    else groups.set(id, { id, name, students: [student] });
  }
  return [...groups.values()].sort((a, b) =>
    a.id === 'unassigned' ? 1 : b.id === 'unassigned' ? -1 : a.name.localeCompare(b.name, 'zh-CN'),
  );
}

function useSelection() {
  const [selected, setSelected] = useState(new Map<string, StudentIdentity>());
  const clear = useCallback(() => setSelected(new Map()), []);
  const toggle = useCallback((student: StudentIdentity, checked: boolean) => {
    setSelected((previous) => {
      const next = new Map(previous);
      if (checked && next.size < MAX_STUDENTS) next.set(student.studentId, student);
      if (!checked) next.delete(student.studentId);
      return next;
    });
  }, []);
  function selectAll(students: StudentIdentity[]) {
    setSelected(new Map(students.map((student) => [student.studentId, student])));
  }
  return { selected, toggle, selectAll, clear };
}

export function RosterView({ unknown, setUnknown, onForbidden }: RosterProps) {
  const t = useTranslation();

  const role = useAuthStore((s) => s.user?.role);
  const [search, setSearch] = useState('');
  const [homeroom, setHomeroom] = useState('');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<RosterDialog | null>(null);
  const [verifying, setVerifying] = useState(false);
  const selection = useSelection();
  const { selected, clear, toggle, selectAll } = selection;
  const url = withQuery('/takeout/roster', {
    search: search.trim().replace(/^demo student(?= |$)/i, '示例学生'),
    homeroom,
    page: page > 1 ? page : undefined,
  });
  const { data, previous, error, loading, reload } = useRead<Roster>(url, search.trim() ? 180 : 0);
  const groups = useMemo(() => byClass(data?.students ?? []), [data]);
  const classes = data?.classes ?? previous?.classes ?? [];
  const filtered = !!(search.trim() || homeroom);
  const locked = !!unknown || loading;
  const targets = data?.targets ?? data?.students.filter((row) => row.manageable) ?? [];
  const checked = !!targets.length && targets.every(({ studentId }) => selected.has(studentId));
  const pageOnly = data?.targets === null;

  function filter(term: string, group: string) {
    setSearch(term);
    setHomeroom(group);
    setPage(1);
    clear();
    setVerifying(false);
  }
  function refresh() {
    setDialog(null);
    clear();
    setVerifying(!!unknown);
    reload();
  }
  function finish(message: string) {
    showToast(message, 'success');
    refresh();
  }
  function uncertain(message: string) {
    setUnknown(message);
    setVerifying(false);
    setDialog(null);
    clear();
  }
  const actions = { onClose: () => setDialog(null), onUnknown: uncertain, onForbidden };

  if (error?.status === 403) return <ForbiddenState />;
  return (
    <div className="space-y-4">
      {unknown && (
        <section role="alert" className="notice bg-warning-light text-warning">
          <IconAlertTriangle size={20} aria-hidden />
          <div className="space-y-2">
            <p className="font-medium">{t('写入结果未知，请刷新核对名单与规则，避免重复提交。')}</p>
            <p>{t(unknown)}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={loading} onClick={refresh}>
                {t('刷新核对')}
              </Button>
              {verifying && data && (
                <Button
                  onClick={() => {
                    setUnknown('');
                    setVerifying(false);
                  }}
                >
                  {t('已核对，恢复操作')}
                </Button>
              )}
            </div>
          </div>
        </section>
      )}
      <div className="flex flex-wrap items-center gap-2 sm:gap-4">
        <div className="w-full sm:min-w-48 sm:max-w-sm sm:flex-1">
          <Search
            label={t('搜索学生')}
            value={search}
            onChange={(term) => filter(term, homeroom)}
          />
        </div>
        <div className="min-w-0 flex-1 sm:max-w-48">
          <Select
            aria-label={t('行政班')}
            value={homeroom}
            onChange={(e) => filter(search, e.target.value)}
            options={[
              { value: '', label: '全部行政班' },
              ...classes.map(({ id, name }) => ({ value: id, label: name })),
            ]}
          />
        </div>
        <Button variant="secondary" className="sm:ml-auto" disabled={loading} onClick={refresh}>
          <IconRefresh size={16} aria-hidden />
          {t('刷新')}
        </Button>
      </div>
      {loading && (
        <div className="panel p-6">
          <SkeletonLoader label={t('正在加载外卖名单')} count={5} />
        </div>
      )}
      {error && (
        <ErrorState description={t(error.message)} requestId={error.requestId} onRetry={refresh} />
      )}
      {data &&
        (!data.total ? (
          <EmptyState
            icon={<IconSchool size={32} />}
            title={t(
              filtered
                ? '没有匹配的学生'
                : role === 'Teacher'
                  ? '当前没有负责的行政班'
                  : '当前范围内暂无学生',
            )}
            description={t(filtered ? '请调整姓名或行政班筛选。' : '请确认行政班归属及授权范围。')}
            action={
              filtered && (
                <Button variant="secondary" onClick={() => filter('', '')}>
                  {t('清除筛选')}
                </Button>
              )
            }
          />
        ) : (
          <>
            {data.canManage ? (
              <div className="sticky top-[var(--topbar-height)] z-sticky flex flex-wrap items-center gap-x-4 gap-y-2 bg-canvas py-2">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={locked || !targets.length}
                    aria-label={t(pageOnly ? '选择本页可管理学生' : '选择当前筛选内可管理学生')}
                    ref={(input) => {
                      if (input)
                        input.indeterminate =
                          !checked && targets.some(({ studentId }) => selected.has(studentId));
                    }}
                    onChange={(event) => (event.target.checked ? selectAll(targets) : clear())}
                  />
                  <span>
                    {t(pageOnly ? '全选本页' : '全选')}
                    {!pageOnly && (
                      <span className="hidden min-[370px]:inline">（{targets.length}）</span>
                    )}
                  </span>
                </label>
                <span role="status" className="sr-only">
                  {t('已选')} {selected.size} {t('人')}
                </span>
                {selected.size > 0 && (
                  <button
                    className="text-link min-h-11 text-sm"
                    type="button"
                    aria-label={t('清空已选')}
                    onClick={clear}
                  >
                    {t('清空')}
                  </button>
                )}
                <Button
                  className="ml-auto max-sm:px-3"
                  aria-label={t('设置外卖权限')}
                  disabled={locked || !selected.size}
                  onClick={() => setDialog({ kind: 'create', students: [...selected.values()] })}
                >
                  <IconPlus size={16} aria-hidden className="hidden sm:block" />
                  <span>
                    {t('设置外卖权限')}
                    {selected.size > 0 && '（' + selected.size + '）'}
                  </span>
                </Button>
              </div>
            ) : (
              <p className="text-sm text-muted">
                {t('当前为只读视图 · 共')} {data.total} {t('名学生')}
              </p>
            )}
            {pageOnly && (
              <p className="text-sm text-muted">
                {t('本次最多设置')} {MAX_STUDENTS} {t('人，可缩小筛选范围后全选。')}
              </p>
            )}
            {groups.map(({ id, name, students }) => (
              <section key={id} className="panel">
                <h2 className="flex items-center gap-2 border-b border-line px-4 py-4 text-sm sm:px-6">
                  {t(name)}
                  <span className="font-normal text-muted">
                    {students.length} {t('人')}
                    {t(data.total > ROSTER_PAGE_SIZE ? '（本页）' : '')}
                  </span>
                </h2>
                <div className="divide-y divide-line">
                  {students.map((student) => (
                    <StudentRow
                      key={student.studentId}
                      student={student}
                      date={data.date}
                      selected={selected.has(student.studentId)}
                      locked={locked}
                      onSelect={toggle}
                      onOpen={setDialog}
                    />
                  ))}
                </div>
              </section>
            ))}
            <Pagination
              page={data.page}
              total={data.total}
              size={ROSTER_PAGE_SIZE}
              onChange={(next) => {
                if (pageOnly) clear();
                setPage(next);
                window.scrollTo({ top: 0 });
              }}
            />
          </>
        ))}
      {data && dialog?.kind === 'create' && (
        <PermissionForm
          {...actions}
          students={dialog.students}
          today={data.date}
          timeZone={data.timeZone}
          onSuccess={() => finish('外卖权限已设置')}
        />
      )}
      {dialog?.kind === 'revoke' && (
        <RevokeDialog
          {...actions}
          student={dialog.student}
          rule={dialog.rule}
          onSuccess={() => finish('规则已撤销')}
        />
      )}
    </div>
  );
}
