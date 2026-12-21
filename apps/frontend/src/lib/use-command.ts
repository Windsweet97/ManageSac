'use client';

import { useRef, useState } from 'react';
import { api } from './api';
import { apiError, commandHeaders, unknownWrite, type RequestError } from './errors';
import { useAuthStore } from '@/store/auth';

type Outcome = { kind: 'ok' } | { kind: 'unknown' | 'rejected'; error: RequestError };

// ref 防止同一渲染周期连续提交。每个逻辑命令只发送一次。
export function useCommand() {
  const active = useRef(false);
  const [busy, setBusy] = useState(false);
  async function submit(
    path: string,
    body: object,
    headers?: Record<string, string>,
  ): Promise<Outcome | undefined> {
    if (active.current) return;
    const token = useAuthStore.getState().accessToken;
    active.current = true;
    setBusy(true);
    try {
      await api.post(path, body, { headers: { ...headers, ...commandHeaders() } });
      if (token === useAuthStore.getState().accessToken) return { kind: 'ok' };
    } catch (reason) {
      if (token === useAuthStore.getState().accessToken)
        return { kind: unknownWrite(reason) ? 'unknown' : 'rejected', error: apiError(reason) };
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  return { busy, submit };
}
