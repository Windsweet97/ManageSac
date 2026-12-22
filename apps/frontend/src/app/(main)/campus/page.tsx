'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { weeklySections } from 'shared';
import { demoName, useTranslation } from '@/lib/language';

import { useEffect, useState, FormEvent } from 'react';
import { api } from '@/lib/api';
import { roleLabels, RoleCode } from 'shared';
import { useAuthStore } from '@/store/auth';
type Spec = {
  kind: string;
  name: string;
  fields: Record<string, string>;
  global: boolean;
  write: boolean;
};
type Row = {
  id: string;
  kind: string;
  revision: number;
  studentId: string | null;
  state: string;
  data: Record<string, string>;
  actions: string[];
  history: { state: string; role: RoleCode; note: string; at: string }[];
};
type Overview = {
  modules: Spec[];
  students: { id: string; fullName: string; studentProfile?: { studentNumber: string } }[];
  rows: Row[];
  zone: string;
};
const input =
  'block mt-1 rounded-md border border-gray-300 p-2.5 bg-white text-sm text-gray-900 w-full min-w-0';
const button =
  'rounded-md bg-primary px-4 py-2 text-sm text-white disabled:opacity-50 hover:bg-primary-dark';
const labels: Record<string, string> = {
  待班主任審批: '確認並送交班主任',
  待行政審批: '同意並送交行政',
  已批准: '批准',
  已拒絕: '拒絕',
  已撤回: '撤回',
  已離校: '核實身分並放行',
  已返校: '確認返校',
  討論中: '回覆',
  已提交: '提交答案',
  已批閱: '批閱',
  待提交: '退回重做',
  待核帳: '提交繳費憑證編號',
  已結清: '確認結清',
  已取消: '取消',
  已掌握: '我記住了',
  待複習: '再次練習',
};
function Channel() {
  const t = useTranslation();
  const [channel, setChannel] = useState('全校');
  return (
    <>
      <label className="text-sm">
        {t('渠道')}
        <select
          className={input}
          name="渠道"
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
        >
          {['全校', '週報', 'LED', '午間廣播'].map((x) => (
            <option value={x} key={x}>
              {t(x)}
            </option>
          ))}
        </select>
      </label>
      {channel === '週報' && (
        <>
          <label className="text-sm">
            {t('週報連結')}
            <input
              className={input}
              required
              name="週報連結"
              type="url"
              placeholder="https://…feishu.cn/wiki/…"
            />
          </label>
          <details className="sm:col-span-2 text-sm">
            <summary className="cursor-pointer text-primary">{t('欄目錨點（選填）')}</summary>
            <p className="my-2 text-muted">{t('貼上各欄目連結中井號後的文字。')}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {weeklySections.map((section) => (
                <label key={section}>
                  {t(section)}
                  <input className={input} name={section} maxLength={121} />
                </label>
              ))}
            </div>
          </details>
        </>
      )}
    </>
  );
}
function Field({ name, type }: { name: string; type: string }) {
  const t = useTranslation();

  const attrs = { className: input, name, required: true };
  return (
    <label className="min-w-0 text-sm text-gray-600">
      {t(name)}
      {type.includes('|') ? (
        <select {...attrs}>
          {type.split('|').map((x) => (
            <option key={x} value={x}>
              {t(x)}
            </option>
          ))}
        </select>
      ) : type === 'textarea' ? (
        <textarea {...attrs} maxLength={2000} />
      ) : (
        <input
          {...attrs}
          type={type === 'amount' ? 'number' : type}
          step={type === 'amount' ? '0.01' : undefined}
          min={type === 'amount' ? 0.01 : type === 'number' ? 1 : undefined}
          maxLength={150}
        />
      )}
    </label>
  );
}
export default function CampusPage() {
  return (
    <Suspense fallback={null}>
      <CampusContent />
    </Suspense>
  );
}
function CampusContent() {
  const params = useSearchParams();
  const t = useTranslation();

  const role = useAuthStore((s) => s.user?.role);
  const [view, setView] = useState<Overview>();
  const [selected, setTab] = useState('');
  const tab = selected || (params?.get('tab') === 'notice' ? 'notice' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [todo, setTodo] = useState(false);
  const [screen, setScreen] = useState('');
  const [day, setDay] = useState('');
  const [open, setOpen] = useState(false);
  async function reload(url?: string, body?: unknown) {
    setBusy(true);
    setError('');
    try {
      if (url) {
        const response = await api.post<{ duplicate?: boolean }>(url, body);
        if (response.data?.duplicate) {
          setError('此週報已發布，請先撤下舊版再更新');
          return;
        }
        setOpen(false);
        setQuery('');
        setTodo(false);
      }
      setView((await api.get<Overview>('/campus')).data);
    } catch (e) {
      setError(
        (e as { response?: { data?: { message?: string } } }).response?.data?.message ||
          '請求失敗，請重新整理核對結果',
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => void reload(), 0);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!screen) return;
    const timer = setInterval(() => void reload(), 30000);
    return () => clearInterval(timer);
  }, [screen]);
  const mod = view?.modules.find((x) => x.kind === tab) ?? view?.modules[0];
  if (!view || !mod)
    return (
      <div role="status">
        {t(error || '正在載入校園工作台…')}
        {error && <button onClick={() => reload()}>{t('重試')}</button>}
      </div>
    );
  const names = new Map(
    view.students.map((s) => [
      s.id,
      demoName(s.fullName, t) + ' · ' + (s.studentProfile?.studentNumber || ''),
    ]),
  );
  const rows = view.rows.filter(
    (r) =>
      r.kind === mod.kind &&
      (!day ||
        (r.data.開始?.slice(0, 10) <= day && r.data.結束?.slice(0, 10) >= day) ||
        r.data.日期 === day) &&
      (!todo || r.actions.length) &&
      [names.get(r.studentId || ''), r.state, t(r.state), ...Object.values(r.data)]
        .join(' ')
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  if (mod.kind === 'schedule') rows.sort((a, b) => a.data.開始.localeCompare(b.data.開始));
  const balances = new Map<string, number>();
  for (const r of view.rows)
    if (r.kind === 'ledger' && r.studentId && r.state === '已記帳') {
      balances.set(
        r.studentId,
        (balances.get(r.studentId) || 0) +
          (r.data.類別 === '充值' ? 1 : -1) * Math.round(Number(r.data.金額) * 100),
      );
    }
  if (screen) {
    const time = new Intl.DateTimeFormat('sv-SE', {
      timeZone: view.zone,
      dateStyle: 'short',
      timeStyle: 'short',
    })
      .format(new Date())
      .replace(' ', 'T');
    const live = view.rows.filter(
      (r) =>
        r.kind === 'notice' &&
        r.data.渠道 === screen &&
        r.state === '已發布' &&
        r.data.開始 <= time &&
        time < r.data.結束,
    );
    return (
      <div className="fixed inset-0 z-50 overflow-auto bg-slate-950 p-10 text-white">
        <button className="float-right" onClick={() => setScreen('')}>
          {t('退出展示')}
        </button>
        <h1 className="mb-12 text-xl text-blue-300">
          {t(screen)} {t('· 校園公告')}
        </h1>
        {t(error) ||
          (!live.length
            ? t('目前沒有公告')
            : live.map((r) => (
                <section key={r.id} className="mb-10 break-words">
                  <h2 className="mb-4 text-5xl">{r.data.標題}</h2>
                  <p className="whitespace-pre-wrap text-3xl leading-relaxed">{r.data.內容}</p>
                </section>
              )))}
      </div>
    );
  }
  function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { studentId, ...data } = Object.fromEntries(new FormData(e.currentTarget));
    void reload('/campus/' + mod!.kind, { studentId, data });
  }
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <nav aria-label={t('校園服務')} className="flex flex-wrap gap-x-4 gap-y-1 border-b">
        {view.modules.map((m) => (
          <button
            key={m.kind}
            aria-pressed={m === mod}
            className={
              'border-b-2 py-2 text-sm ' +
              (m === mod
                ? 'border-primary text-primary font-semibold'
                : 'border-transparent text-gray-600')
            }
            onClick={() => {
              setDay('');
              setTab(m.kind);
              setOpen(false);
              setQuery('');
              setTodo(false);
              setError('');
            }}
          >
            {t(m.name)}
          </button>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold">{t(mod.name)}</h1>
          <p className="mt-1 text-xs text-gray-500">
            {t('學校時區 ·')} {view.zone}
          </p>
        </div>
        <button className="text-sm text-primary" disabled={busy} onClick={() => reload()}>
          {t('重新整理')}
        </button>
        {mod.kind === 'attendance' && (
          <Link className={button} href="/attendance">
            {t('開啟考勤工作台')}
          </Link>
        )}
        {mod.write && (
          <button className={button} onClick={() => setOpen(!open)}>
            {t(open ? '收起' : mod.kind === 'leave' ? '申請請假' : '新增紀錄')}
          </button>
        )}
      </div>
      {mod.kind === 'leave' && (
        <p className="rounded-md bg-blue-50 p-3 text-sm text-primary-dark">
          {t(
            role === 'SecurityGuard'
              ? '請核對學生證。僅顯示有效放行及待返校紀錄。'
              : '家長確認 → 班主任審批 → 行政批准 → 門衛核驗離校與返校',
          )}
        </p>
      )}
      {error && (
        <div role="alert" className="sticky top-16 z-10 rounded bg-red-50 p-3 text-red-800">
          {t(error)}
        </div>
      )}
      {mod.kind === 'notice' && (
        <div className="flex gap-4">
          {['LED', '午間廣播'].map((channel) => (
            <button className="text-primary" key={channel} onClick={() => setScreen(channel)}>
              {t(channel)} {t('展示')}
            </button>
          ))}
        </div>
      )}
      {mod.kind === 'ledger' &&
        Array.from(balances).map(([id, v]) => (
          <p key={id}>
            {names.get(id)} {t('· 帳面餘額')} {(v / 100).toFixed(2)}
          </p>
        ))}
      {['schedule', 'attendance'].includes(mod.kind) && (
        <label className="block text-sm">
          {t('按日期篩選')}{' '}
          <input
            type="date"
            className="rounded border p-2"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
      )}
      {open && mod.write && (
        <form
          key={mod.kind}
          onSubmit={create}
          className="grid gap-4 rounded-lg border bg-white p-5 sm:grid-cols-2"
        >
          {!mod.global && (
            <label className="text-sm text-gray-600">
              {t('學生')}
              <select required name="studentId" className={input}>
                {Array.from(names).map(([id, n]) => (
                  <option key={id} value={id}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {Object.entries(mod.fields).map(([name, type]) =>
            mod.kind === 'notice' && name === '渠道' ? (
              <Channel key={name} />
            ) : (
              <Field key={name} name={name} type={type} />
            ),
          )}
          <div className="self-end">
            <button className={button} disabled={busy || (!mod.global && !names.size)}>
              {t('送出')}
            </button>
          </div>
        </form>
      )}
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <input
          aria-label={t('搜尋')}
          placeholder={t('搜尋姓名、學號或內容')}
          className="min-w-0 flex-1 rounded-md border p-2"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <label>
          <input type="checkbox" checked={todo} onChange={(e) => setTodo(e.target.checked)} />{' '}
          {t('可操作')}
        </label>
        <span>
          {rows.length} {t('筆')}
        </span>
      </div>
      {!rows.length && (
        <p className="rounded-lg border bg-white py-12 text-center text-gray-500">
          {t('目前沒有符合條件的紀錄')}
        </p>
      )}
      {rows.map((r) => (
        <article
          key={r.id + '-' + r.revision}
          className="space-y-3 rounded-lg border bg-white p-5 text-sm"
        >
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">
              {r.studentId ? names.get(r.studentId) : r.data.標題 || r.data.主題}
            </h2>
            <span className="rounded bg-blue-50 px-2 py-1 text-primary">{t(r.state)}</span>
          </header>
          <dl className="grid gap-3 sm:grid-cols-2">
            {Object.entries(r.data).map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-xs text-gray-500">{t(k)}</dt>
                <dd className="whitespace-pre-wrap break-words">
                  {r.kind === 'study' && k !== '單字' ? (
                    <details>
                      <summary>
                        {t('查看')}
                        {t(k)}
                      </summary>
                      {v}
                    </details>
                  ) : mod.fields[k]?.includes('|') ? (
                    t(v)
                  ) : (
                    v.replace(/^(\d{4}-\d\d-\d\d)T/, '$1 ')
                  )}
                </dd>
              </div>
            ))}
          </dl>
          {!!r.history.length && (
            <details open={r.history.some((h) => h.note)}>
              <summary className="cursor-pointer text-gray-500">
                {t('處理紀錄 ·')} {r.history.length}
              </summary>
              {r.history.map((h, i) => (
                <p className="mt-2 whitespace-pre-wrap break-words" key={i}>
                  {new Date(h.at).toLocaleString(t('zh-TW'), { timeZone: view.zone })} ·{' '}
                  {t(roleLabels[h.role])} · {t(h.state)} {h.note}
                </p>
              ))}
            </details>
          )}
          {!!r.actions.length && (
            <form
              className="flex flex-wrap items-center gap-2 border-t pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                const state = (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value');
                if (
                  !state ||
                  !window.confirm(
                    (names.get(r.studentId || '') || t(mod.name)) +
                      t(' · 確認') +
                      t(labels[state] || state) +
                      t('？'),
                  )
                )
                  return;
                void reload('/campus/' + r.kind + '/' + r.id, {
                  revision: r.revision,
                  state,
                  note: new FormData(e.currentTarget).get('note'),
                });
              }}
            >
              {role !== 'SecurityGuard' && (
                <textarea
                  className={input}
                  aria-label={t('處理內容')}
                  name="note"
                  maxLength={2000}
                  placeholder={t('填寫意見、回覆、答案或憑證編號。拒絕時請填寫原因。')}
                />
              )}
              {r.actions.map((s) => (
                <button
                  key={s}
                  disabled={busy}
                  className={
                    ['已拒絕', '已撤回', '已取消'].includes(s)
                      ? 'rounded border px-4 py-2 text-red-700'
                      : button
                  }
                  value={s}
                >
                  {t(labels[s] || s)}
                </button>
              ))}
            </form>
          )}
        </article>
      ))}
    </div>
  );
}
