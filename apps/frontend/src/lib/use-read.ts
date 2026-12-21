'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api';
import { apiError, type RequestError } from './errors';

type Result<T> = { data: T; error: null } | { data: null; error: RequestError };

interface ReadState<T> {
  key: object;
  result: Result<T>;
}

// 参数变化立即隐藏之前的结果，取消失效请求。重试只重新读取当前资源。
export function useRead<T>(url: string | null, delay = 0) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<ReadState<T>>();
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  const key = useMemo(() => ({ revision, url }), [revision, url]);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load(endpoint: string) {
      try {
        const { data } = await api.get<T>(endpoint, { signal });
        if (!signal.aborted) setState({ key, result: { data, error: null } });
      } catch (error) {
        if (!signal.aborted) setState({ key, result: { data: null, error: apiError(error) } });
      }
    }
    const timer = window.setTimeout(() => void load(url), delay);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [url, delay, key]);

  const result = state?.key === key ? state.result : null;
  return {
    data: result?.data ?? null,
    previous: state?.result.data ?? null,
    error: result?.error ?? null,
    loading: !!url && !result,
    reload,
  };
}
