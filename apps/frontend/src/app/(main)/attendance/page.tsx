'use client';
import { useState } from 'react';
import { IconRefresh, IconCalendar } from '@tabler/icons-react';
import { marks, teachingWeek, type Status, type Roll, type RollRow, type RollChange } from 'shared';
import { api } from '@/lib/api';
import { apiError } from '@/lib/errors';
import { demoName, useEnglish, useTranslation } from '@/lib/language';
import { useRead } from '@/lib/use-read';

const fields = 'min-w-0 rounded-lg border border-line bg-white px-3 py-2 text-sm';
const button = 'rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-50';
const options: Record<Status | 'clear', string> = {
  pending: '未點名',
  leave: '已准假',
  closed: '非上課日',
  present: '出席',
  late: '遲到',
  absent: '缺席',
  early: '早退',
  clear: '清除紀錄',
};
const tones: Record<Status, string> = {
  pending: 'bg-neutral-100 text-muted',
  closed: 'bg-neutral-100 text-muted',
  leave: 'bg-primary-light text-primary',
  present: 'bg-success-light text-success',
  late: 'bg-warning-light text-warning',
  absent: 'bg-danger-light text-danger',
  early: 'bg-warning-light text-warning',
};
const keyOf = (r: RollRow) => r.studentId + '/' + r.slot;
type Edit = RollChange['mark'];
export default function AttendancePage() {
  const en = useEnglish(),
    t = useTranslation();
  const [date, setDate] = useState('');
  const [slot, setSlot] = useState('arrival');
  const [group, setGroup] = useState('');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Record<string, Edit>>({});
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useRead<Roll>(
    '/attendance' + (date ? '?date=' + date : ''),
  );
  const count = Object.keys(draft).length;
  const locked = busy || count > 0;
  const groups = new Map(data?.rows.map((r) => [r.classId, r.className]));
  const roster = data?.rows.filter((r) => !group || r.classId === group) ?? [];
  const periods = Array.from(new Set(roster.map((r) => r.slot)))
    .filter((s) => s !== 'arrival')
    .sort();
  const session = (r: RollRow) => (r.slot === 'arrival' ? t('到校') : r.course);
  const rows = roster
    .filter(
      (r) =>
        (slot === 'all' || r.slot === slot) &&
        [r.name, demoName(r.name, t), r.number, session(r)]
          .join(' ')
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => a.start.localeCompare(b.start));
  function available(r: RollRow) {
    return !!data?.editable && data.date + 'T' + r.start <= data.now;
  }
  const bulk = rows.filter(
    (r) => available(r) && r.status === 'pending' && r.coverage === 'none' && !draft[keyOf(r)],
  );
  const changes = rows.filter((r) => draft[keyOf(r)]);
  const needsReason = changes.some((r) => r.saved || r.coverage !== 'none' || data?.closed);
  const week = data ? teachingWeek(data.date) : null;
  function reset() {
    setDraft({});
    setReason('');
    setMessage('');
  }
  async function submit() {
    if (!data || !count || count !== changes.length || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const payload: RollChange[] = changes.map((r) => ({
        studentId: r.studentId,
        slot: r.slot,
        mark: draft[keyOf(r)],
        version: r.version,
        note: reason.trim(),
      }));
      await api.post('/attendance/batch', { date: data.date, changes: payload });
      reset();
      setMessage(t('已儲存考勤') + ' · ' + count);
      reload();
    } catch (e) {
      setMessage(t(apiError(e).message));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-5">
      <header className="page-heading">
        <div>
          <h1>{t('到校與課堂考勤')}</h1>
          <p className="mt-2 text-sm text-muted">
            {data?.zone} {week !== null ? ' · W' + week : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            className={fields}
            type="date"
            aria-label={t('日期')}
            min="2026-08-01"
            max="2027-06-30"
            disabled={locked}
            value={date || data?.date || ''}
            onChange={(e) => {
              setDate(e.target.value);
              setSlot('arrival');
              setGroup('');
              setQuery('');
              reset();
            }}
          />
          <button
            disabled={locked}
            className={fields}
            onClick={() => {
              setDate('');
              setSlot('arrival');
              reset();
              reload();
            }}
          >
            {t('今天')}
          </button>
          <button
            className={fields}
            disabled={locked}
            aria-label={t('重新整理')}
            onClick={() => {
              reset();
              reload();
            }}
          >
            <IconRefresh size={18} />
          </button>
        </div>
      </header>
      {message && (
        <p role="status" className="rounded-lg bg-primary-light p-3 text-sm text-primary-dark">
          {message}
        </p>
      )}
      {loading && <p>{t('正在加载')}</p>}
      {error && <p role="alert">{t(error.message)}</p>}
      {data && (
        <>
          <div
            className={
              'flex items-start gap-3 rounded-xl p-4 text-sm ' +
              (data.closed ? 'bg-warning-light text-warning' : 'bg-primary-light text-primary-dark')
            }
          >
            <IconCalendar size={20} className="shrink-0" />
            <div>
              <strong>{data.closed ? t('非上課日') : t('上課日')}</strong>
              {data.calendar.map((e) => (
                <span key={e.id}> · {en ? e.en : e.zh}</span>
              ))}
              <p className="mt-1">
                {data.closed
                  ? t('今天不自動點名，特殊活動補登須填原因。')
                  : t('完全覆蓋的假單顯示已准假，部分重疊須核對。')}
              </p>
            </div>
          </div>
          <section className="panel overflow-hidden">
            <div className="flex flex-wrap gap-2 border-b border-line p-4">
              <select
                className={fields}
                aria-label={t('行政班')}
                disabled={locked}
                value={group}
                onChange={(e) => {
                  setGroup(e.target.value);
                  setSlot('arrival');
                  reset();
                }}
              >
                <option value="">{t('全部行政班')}</option>
                {Array.from(groups).map(([id, name]) => (
                  <option key={id} value={id}>
                    {t(name || '未分班')}
                  </option>
                ))}
              </select>
              <select
                className={fields}
                aria-label={t('節次')}
                value={slot}
                disabled={locked}
                onChange={(e) => {
                  setSlot(e.target.value);
                  reset();
                }}
              >
                <option value="arrival">{t('到校')} · 08:00</option>
                {periods.map((s) => (
                  <option key={s} value={s}>
                    {s} ·{' '}
                    {Array.from(
                      new Set(roster.filter((r) => r.slot === s).map((r) => r.course)),
                    ).join(' / ')}
                  </option>
                ))}
                <option value="all">{t('全天明細')}</option>
              </select>
              <input
                className={fields + ' flex-1'}
                disabled={locked}
                placeholder={t('搜尋姓名、學號或內容')}
                aria-label={t('搜尋')}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 border-b border-line px-4 py-3 text-sm">
              {(Object.keys(tones) as Status[]).map((s) => {
                const n = rows.filter((r) => r.status === s).length;
                return n ? (
                  <span key={s}>
                    {t(options[s])} <b>{n}</b>
                  </span>
                ) : null;
              })}
            </div>
            {data.editable && (
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-4 text-sm">
                <span>
                  {data.date > data.today ? t('未來日期只供預覽') : t('僅可登記已開始的時段')}
                </span>
                {slot !== 'all' && (
                  <button
                    className="text-primary disabled:text-muted"
                    disabled={busy || !bulk.length || bulk.length + count > 300}
                    onClick={() => {
                      setDraft({
                        ...draft,
                        ...Object.fromEntries(bulk.map((r) => [keyOf(r), 'present' as const])),
                      });
                      setMessage('');
                    }}
                  >
                    {t('未點名者設為出席')} ({bulk.length})
                  </button>
                )}
              </div>
            )}
            {!rows.length && (
              <p className="p-6 text-center text-muted">{t('目前沒有符合條件的紀錄')}</p>
            )}
            <div className="divide-y divide-line">
              {rows.map((r) => {
                const key = keyOf(r);
                return (
                  <article
                    className="grid items-center gap-3 p-4 md:grid-cols-[1.3fr_1.3fr_1fr_auto]"
                    key={key}
                  >
                    <div>
                      <h2 className="font-semibold">{demoName(r.name, t)}</h2>
                      <p className="text-xs text-muted">
                        {t(r.className)} · {r.number}
                      </p>
                    </div>
                    <div className="min-w-0 break-words text-sm">
                      {session(r)}{' '}
                      {r.template && <span className="text-xs text-muted"> · {t('示例節次')}</span>}
                      <p className="text-xs text-muted">
                        {r.start}
                        {r.slot !== 'arrival' ? ' – ' + r.end : ''}
                      </p>
                      {r.coverage === 'partial' && (
                        <p className="text-warning">{t('部分時段已准假')}</p>
                      )}
                      {r.coverage === 'full' && r.status !== 'leave' && (
                        <p className="text-warning">{t('此時段已准假')}</p>
                      )}
                    </div>
                    <div>
                      <span className={'rounded-md px-2 py-1 text-sm ' + tones[r.status]}>
                        {t(options[r.status])}
                      </span>
                      {!!r.history.length && (
                        <details className="mt-2 text-xs text-muted">
                          <summary className="cursor-pointer">
                            {t('處理紀錄')} ({r.history.length})
                          </summary>
                          {r.history.map((h, i) => (
                            <p className="mt-2 break-words" key={i}>
                              {new Date(h.at).toLocaleString(en ? 'en-GB' : 'zh-TW', {
                                timeZone: data.zone,
                              })}{' '}
                              · {t(options[h.mark as Edit])} · {h.source} {h.note}
                            </p>
                          ))}
                        </details>
                      )}
                    </div>
                    {data.editable && (
                      <select
                        aria-label={demoName(r.name, t) + ' ' + r.start}
                        disabled={busy || !available(r)}
                        className={fields + (draft[key] ? ' border-primary bg-primary-light' : '')}
                        value={draft[key] ?? ''}
                        onChange={(e) => {
                          const next = { ...draft };
                          if (e.target.value) next[key] = e.target.value as Edit;
                          else delete next[key];
                          setDraft(next);
                          setMessage('');
                        }}
                      >
                        <option value="">{available(r) ? t('選擇狀態') : t('尚未開始')}</option>
                        {marks.map((m) => (
                          <option key={m} value={m}>
                            {t(options[m])}
                          </option>
                        ))}
                        {r.saved && <option value="clear">{t('清除紀錄')}</option>}
                      </select>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
          {count > 0 && (
            <div className="sticky bottom-2 flex flex-wrap items-center gap-3 rounded-xl border border-line bg-white p-4 shadow-lg">
              <input
                disabled={busy}
                value={reason}
                maxLength={300}
                className={fields + ' flex-1'}
                placeholder={t(needsReason ? '請填寫核對或更正原因' : '備註（選填）')}
                aria-label={t('備註')}
                onChange={(e) => setReason(e.target.value)}
              />
              <button disabled={busy} className="text-sm text-muted" onClick={reset}>
                {t('取消')}
              </button>
              <button
                className={button}
                disabled={busy || count > 300 || (needsReason && !reason.trim())}
                onClick={submit}
              >
                {t('儲存考勤')} ({count})
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
