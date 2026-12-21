'use client';
import { useEffect, useState } from 'react';
import { IconCalendar, IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import {
  schoolMonths,
  teachingDays,
  teachingWeek,
  eventTypes,
  type SchoolCalendar,
  type CalendarEntry,
} from 'shared';
import { useRead } from '@/lib/use-read';
import { useEnglish } from '@/lib/language';

const types = {
  teaching: ['教學安排', 'Academic', 'bg-lime-500'],
  campus: ['校園安排', 'Campus', 'bg-sky-500'],
  activity: ['校園活動', 'Activities', 'bg-purple-500'],
  conference: ['家長會', 'Conferences', 'bg-yellow-400'],
  holiday: ['假期', 'Holidays', 'bg-rose-500'],
  festival: ['節日', 'Festivals', 'bg-orange-400'],
};
function range(e: CalendarEntry) {
  const short = (d: string) => d.slice(5).replace('-', '/');
  return short(e.start) + (e.start === e.end ? '' : ' – ' + short(e.end));
}
export function SchoolCalendarPanel() {
  const { data, previous, error, reload } = useRead<SchoolCalendar>('/campus/calendar');
  const en = useEnglish();
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) reload();
    };
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);
  const calendar = data ?? previous;
  if (error)
    return (
      <button className="p-4 text-sm text-primary" onClick={reload}>
        {en ? 'Reload school calendar' : '重新載入校曆'}
      </button>
    );
  return calendar ? <CalendarView calendar={calendar} /> : null;
}
export function CalendarView({ calendar }: { calendar: SchoolCalendar }) {
  const en = useEnglish();
  const { today, events, source } = calendar;
  const [expanded, setExpanded] = useState(false);
  const [chosen, setChosen] = useState('');
  const [day, setDay] = useState('');
  const current = today.slice(0, 7);
  const month =
    chosen ||
    (current < schoolMonths[0]
      ? schoolMonths[0]
      : current > schoolMonths[10]
        ? schoolMonths[10]
        : current);
  const index = schoolMonths.indexOf(month);
  const date = new Date(month + '-01T00:00:00Z');
  const pad = (n: number) => String(n).padStart(2, '0');
  const first = (date.getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  const week = teachingWeek(today);
  const sorted = [...events].sort((a, b) => a.start.localeCompare(b.start));
  const upcoming = sorted.filter((e) => e.end >= today).slice(0, 2);
  const inMonth = sorted.filter((e) => e.start.slice(0, 7) <= month && e.end.slice(0, 7) >= month);
  const onDate = (d: string) => inMonth.filter((e) => e.start <= d && e.end >= d);
  const list = day ? onDate(day) : inMonth;
  const title = (e: CalendarEntry) => (en ? e.en : e.zh);
  const change = (m: string) => {
    setChosen(m);
    setDay('');
  };
  const monthName = (m: string) =>
    new Date(m + '-01T00:00:00Z').toLocaleDateString(en ? 'en-GB' : 'zh-TW', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'long',
    });
  return (
    <section
      aria-label={en ? 'School calendar' : '校曆'}
      className="border-b border-line bg-slate-50/70 p-4 sm:px-6"
    >
      <div className="flex flex-wrap items-center gap-2">
        <IconCalendar size={19} className="text-primary" aria-hidden />
        <h3 className="text-sm">SAIE 2026–27 · {en ? 'School calendar' : '校曆'}</h3>
        {week !== null && <span className="text-xs text-muted">W{week}</span>}
        <button
          type="button"
          aria-expanded={expanded}
          className="ml-auto py-2 text-sm font-medium text-primary"
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? (en ? 'Close calendar' : '收起校曆') : en ? 'View calendar' : '查看校曆'}
        </button>
      </div>
      {!expanded ? (
        <div className="mt-1 grid gap-2 md:grid-cols-2">
          {upcoming.map((e) => (
            <button
              key={e.id}
              className="flex items-center gap-2 rounded-lg border border-line bg-white p-3 text-left text-sm hover:border-primary"
              onClick={() => {
                change((e.start < today ? today : e.start).slice(0, 7));
                setDay(e.start < today ? today : e.start);
                setExpanded(true);
              }}
            >
              <span className={'size-2 shrink-0 rounded-full ' + types[e.type][2]} />
              <span className="shrink-0 text-xs tabular-nums text-muted">{range(e)}</span>
              <span className="min-w-0 break-words">{title(e)}</span>
              {e.start <= today && (
                <span className="ml-auto text-xs text-primary">{en ? 'Now' : '進行中'}</span>
              )}
            </button>
          ))}
          {!upcoming.length && (
            <p className="text-sm text-muted">{en ? 'No upcoming events' : '暫無後續活動'}</p>
          )}
        </div>
      ) : (
        <>
          <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
            <div className="min-w-0 rounded-xl border border-line bg-white p-2 sm:p-4">
              <div className="mb-3 flex items-center justify-between">
                <button
                  aria-label={en ? 'Previous month' : '上個月'}
                  disabled={index === 0}
                  onClick={() => change(schoolMonths[index - 1])}
                  className="p-2 disabled:opacity-25"
                >
                  <IconChevronLeft size={18} />
                </button>
                <select
                  aria-label={en ? 'Month' : '月份'}
                  value={month}
                  className="bg-white text-sm font-semibold"
                  onChange={(e) => change(e.target.value)}
                >
                  {schoolMonths.map((m) => (
                    <option key={m} value={m}>
                      {monthName(m)}
                    </option>
                  ))}
                </select>
                <button
                  aria-label={en ? 'Next month' : '下個月'}
                  disabled={index === 10}
                  onClick={() => change(schoolMonths[index + 1])}
                  className="p-2 disabled:opacity-25"
                >
                  <IconChevronRight size={18} />
                </button>
              </div>
              <div className="grid grid-cols-8 text-center text-xs">
                {[
                  'W',
                  ...(en
                    ? ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
                    : ['一', '二', '三', '四', '五', '六', '日']),
                ].map((d) => (
                  <span className="mb-2 text-muted" key={d}>
                    {d}
                  </span>
                ))}
                {Array.from({ length: Math.ceil((first + days) / 7) }, (_, row) => {
                  const start = row * 7 - first + 1;
                  const number = teachingWeek(month + '-' + pad(Math.max(start, 1)));
                  return (
                    <div key={row} className="contents">
                      <span className="self-center text-muted">{number ?? '–'}</span>
                      {Array.from({ length: 7 }, (_, col) => {
                        const n = start + col;
                        if (n < 1 || n > days) return <span key={col} />;
                        const d = month + '-' + pad(n);
                        const matches = onDate(d);
                        const label = [d, ...matches.map(title)].join(' · ');
                        return (
                          <button
                            type="button"
                            key={d}
                            aria-pressed={day === d}
                            aria-current={d === today ? 'date' : undefined}
                            aria-label={label}
                            title={label}
                            onClick={() => setDay(day === d ? '' : d)}
                            className={
                              'flex h-10 flex-col items-center justify-center gap-1 rounded-md ' +
                              (day === d
                                ? 'bg-primary text-white'
                                : d === today
                                  ? 'bg-primary-light font-bold text-primary'
                                  : 'hover:bg-slate-100')
                            }
                          >
                            {n}
                            <span className="flex h-1 gap-0.5">
                              {Array.from(new Set(matches.map((e) => e.type))).map((type) => (
                                <span
                                  key={type}
                                  className={'size-1 rounded-full ' + types[type][2]}
                                />
                              ))}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-3 text-xs text-muted">
                {eventTypes.map((type) => (
                  <span className="flex items-center gap-1" key={type}>
                    <span className={'size-2 rounded-full ' + types[type][2]} />
                    {types[type][en ? 1 : 0]}
                  </span>
                ))}
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-1 border-b border-line pb-3 text-sm">
                <h4 className="font-semibold">{day || monthName(month)}</h4>
                {day ? (
                  <button className="text-primary" onClick={() => setDay('')}>
                    {en ? 'All month' : '整月安排'}
                  </button>
                ) : (
                  source === 'SAIE' && (
                    <span className="text-muted">
                      {teachingDays[index]} {en ? 'teaching days' : '個教學日'}
                    </span>
                  )
                )}
              </div>
              {list.map((e) => (
                <div
                  className="flex items-start gap-2 border-b border-line py-3 text-sm"
                  key={e.id}
                >
                  <span className={'mt-1.5 size-2 shrink-0 rounded-full ' + types[e.type][2]} />
                  <div className="min-w-0 break-words">
                    <p className="text-xs text-muted">
                      {range(e)} · {types[e.type][en ? 1 : 0]}
                    </p>
                    {title(e)}
                  </div>
                </div>
              ))}
              {!list.length && (
                <p className="py-4 text-sm text-muted">
                  {en ? 'No events listed' : '校曆沒有標記事項'}
                </p>
              )}
            </div>
          </div>
          <footer className="mt-4 flex flex-wrap gap-2 text-xs text-muted">
            <span>
              {source} · {calendar.zone}
            </span>
            {source === 'SAIE' && (
              <span>
                {en
                  ? '185 teaching days · Term 1: 96 · Term 2: 89 · Staff: 191 days'
                  : '全年教學 185 天 · 上學期 96 天 · 下學期 89 天 · 教師工作 191 天'}
              </span>
            )}
            {schoolMonths.includes(current) && (
              <button
                className="ml-auto text-primary"
                onClick={() => {
                  change(current);
                  setDay(today);
                }}
              >
                {en ? 'Today' : '今天'}
              </button>
            )}
          </footer>
        </>
      )}
    </section>
  );
}
