import { useCallback, useEffect, useRef, useState } from 'react';
import type { Meal, Today } from 'shared';
import { api, type ReadResponse } from '@/lib/api';
import { apiError, type RequestError } from '@/lib/errors';

const OFFLINE = '当前离线，请连接网络后刷新核对。';
const POLL_MS = 30_000;

interface DailyOptions {
  initial?: Meal;
  poll?: boolean;
  paused?: boolean;
}

async function readToday(
  meal: Meal | undefined,
  signal: AbortSignal,
  previous?: ReadResponse<Today>,
) {
  if (!navigator.onLine) throw new Error(OFFLINE);
  // 未指定餐次时由服务端按学校时区选餐，第一次打开只需一次请求。
  return api.get<Today>('/takeout/today', { params: { meal }, signal, previous });
}

export function useDaily({ initial, poll = false, paused = false }: DailyOptions = {}) {
  const [meal, setMeal] = useState(initial);
  const [today, setToday] = useState<Today | null>(null);
  const [checkedAt, setCheckedAt] = useState<Date | null>(null);
  const [error, setError] = useState<RequestError | null>(null);
  const [loading, setLoading] = useState(true);
  const running = useRef<AbortController | null>(null);
  // 仅保留当前页面上一次成功核对的名单。每次轮询仍由服务端重新鉴权、查询并比较。
  const previous = useRef<ReadResponse<Today> | undefined>(undefined);

  const offline = useCallback(() => {
    running.current?.abort();
    running.current = null;
    previous.current = undefined;
    setToday(null);
    setLoading(false);
    setError({ status: undefined, message: OFFLINE, requestId: undefined });
  }, []);

  const load = useCallback(
    (background = false) => {
      if (background && running.current) return;
      running.current?.abort();
      const controller = new AbortController();
      const { signal } = controller;
      running.current = controller;
      return readToday(meal, signal, previous.current)
        .then(
          (response) => {
            if (signal.aborted) return;
            previous.current = response.etag ? response : undefined;
            setToday(response.data);
            if (poll) setCheckedAt(new Date());
            setError(null);
          },
          (reason: unknown) => {
            if (signal.aborted) return;
            previous.current = undefined;
            if (!navigator.onLine) return offline();
            const detail = apiError(reason);
            setToday(null);
            setError(
              detail.status
                ? detail
                : { ...detail, message: '网络请求失败，请检查连接并刷新核对。' },
            );
          },
        )
        .finally(() => {
          if (running.current === controller) {
            running.current = null;
            if (!signal.aborted) setLoading(false);
          }
        });
    },
    [meal, offline, poll],
  );

  useEffect(() => {
    void load();
    return () => {
      running.current?.abort();
    };
  }, [load]);

  const refresh = useCallback(() => {
    setLoading(true);
    return load();
  }, [load]);

  const forbidden = error?.status === 403;
  useEffect(() => {
    if (forbidden) return;
    function resume() {
      if (!document.hidden && !paused) void load(true);
    }
    const timer = poll ? window.setInterval(resume, POLL_MS) : undefined;
    if (poll) document.addEventListener('visibilitychange', resume);
    window.addEventListener('online', resume);
    window.addEventListener('offline', offline);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', offline);
    };
  }, [forbidden, paused, load, offline, poll]);

  function chooseMeal(next: Meal) {
    if (next === (meal ?? today?.meal)) return;
    running.current?.abort();
    previous.current = undefined;
    setToday(null);
    setError(null);
    setLoading(true);
    setMeal(next);
  }
  return { meal: meal ?? today?.meal, today, checkedAt, loading, error, refresh, chooseMeal };
}
