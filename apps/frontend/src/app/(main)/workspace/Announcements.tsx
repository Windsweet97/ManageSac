'use client';
import { SchoolCalendarPanel } from './SchoolCalendarPanel';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { IconSpeakerphone, IconArrowUpRight, IconRefresh } from '@tabler/icons-react';
import type { NoticeFeed } from 'shared';
import { useTranslation } from '@/lib/language';
import { useRead } from '@/lib/use-read';
import { useAuthStore } from '@/store/auth';

export function Announcements() {
  const t = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const { data, previous, error, reload } = useRead<NoticeFeed>('/campus/announcements');
  const [all, setAll] = useState(false);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) reload();
    };
    const interval = setInterval(refresh, 30000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);
  const feed = data ?? previous;
  const items = feed?.items ?? [];
  return (
    <section className="panel overflow-hidden" aria-labelledby="school-news">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-4 sm:px-6">
        <IconSpeakerphone size={22} className="text-primary" aria-hidden />
        <h2 id="school-news" className="mr-auto text-lg">
          {t('校園公告')}
        </h2>
        {['Admin', 'Principal'].includes(role ?? '') && (
          <Link href="/campus?tab=notice" className="text-link text-sm">
            {t('管理公告')}
          </Link>
        )}
        <button
          type="button"
          className="p-2 text-muted hover:text-primary"
          aria-label={t('更新公告')}
          onClick={reload}
        >
          <IconRefresh size={18} />
        </button>
      </header>
      <SchoolCalendarPanel />
      {error ? (
        <p role="alert" className="p-5 text-sm text-danger">
          {t('公告暫時無法載入')}{' '}
          <button onClick={reload} className="text-link">
            {t('重試')}
          </button>
        </p>
      ) : !items.length ? (
        <p className="p-5 text-sm text-muted">{t(feed ? '目前沒有公告' : '正在載入公告')}</p>
      ) : (
        <>
          <div className="divide-y divide-line">
            {items.slice(0, all ? items.length : 3).map((item) => (
              <article
                key={item.id}
                className="grid min-w-0 gap-3 p-5 sm:grid-cols-[8rem_minmax(0,1fr)] sm:p-6"
              >
                <div className="flex items-center gap-2 text-xs text-muted sm:block">
                  <span className="inline-block rounded-md bg-primary-light px-2 py-1 font-medium text-primary-dark">
                    {t(item.reportUrl ? '週報' : '全校')}
                  </span>
                  <time className="block sm:mt-3" dateTime={item.startsAt}>
                    {item.startsAt.replace('T', ' ')}
                  </time>
                </div>
                <div className="min-w-0 break-words">
                  <h3 className="text-base font-semibold">{item.title}</h3>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">
                    {item.summary}
                  </p>
                  {!!item.sections.length && (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {item.sections.map((section) => (
                        <a
                          key={section.title}
                          href={section.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-md border border-line px-3 py-2 text-sm hover:bg-primary-light"
                        >
                          {t(section.title)}
                        </a>
                      ))}
                    </div>
                  )}
                  {item.reportUrl && (
                    <a
                      href={item.reportUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-link mt-4 inline-flex items-center gap-1 text-sm"
                    >
                      {t('閱讀完整週報')}
                      <IconArrowUpRight size={16} />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
          {items.length > 3 && (
            <button
              className="text-link w-full border-t border-line p-3 text-sm"
              onClick={() => setAll(!all)}
            >
              {t(all ? '收起' : '全部公告')} ({items.length})
            </button>
          )}
        </>
      )}
    </section>
  );
}
