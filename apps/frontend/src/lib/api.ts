import { useAuthStore } from '@/store/auth';

interface RequestOptions {
  signal?: AbortSignal;
  params?: Record<string, string | number | undefined>;
  headers?: Record<string, string>;
}

export interface ReadResponse<T> {
  data: T;
  etag?: string;
}

type ReadOptions<T> = RequestOptions & { previous?: ReadResponse<T> };

export function withQuery(path: string, params?: RequestOptions['params']) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value !== undefined && value !== '') query.set(key, String(value));
  }
  return query.size ? path + '?' + query.toString() : path;
}

export class ApiError extends Error {
  constructor(
    readonly response: {
      status: number;
      data: { message?: string | string[] };
      headers: { 'x-request-id': string | null };
    },
  ) {
    super('HTTP ' + response.status);
  }
}

// 同源 JSON 客户端。读请求可中断，写请求从不自动重试。
async function request<T>(
  method: 'GET' | 'POST',
  path: string,
  options: ReadOptions<T> = {},
  body?: unknown,
): Promise<ReadResponse<T>> {
  const token = useAuthStore.getState().accessToken;
  const previous = method === 'GET' ? options.previous : undefined;
  const timeout = AbortSignal.timeout(15_000);
  const response = await fetch('/api' + withQuery(path, options.params), {
    method,
    cache: 'no-store',
    signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token && path !== '/auth/dev-login' ? { Authorization: 'Bearer ' + token } : {}),
      // 明确禁止落盘，同时保留条件请求。浏览器默认添加的 no-cache 会使 Express 忽略旧标签。
      ...(previous?.etag && { 'If-None-Match': previous.etag, 'Cache-Control': 'no-store' }),
      ...options.headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 304 && previous?.etag) return previous;
  if (!response.ok) {
    const session = useAuthStore.getState();
    // 延迟到达的旧会话 401 不能登出刚切换的账号。
    if (
      response.status === 401 &&
      token &&
      session.accessToken === token &&
      path !== '/auth/dev-login'
    )
      session.clear();
    throw new ApiError({
      status: response.status,
      data: await response.json().catch(() => ({})),
      headers: { 'x-request-id': response.headers.get('x-request-id') },
    });
  }
  return {
    data: response.status === 204 ? undefined : await response.json(),
    etag: method === 'GET' ? (response.headers.get('etag') ?? undefined) : undefined,
  };
}

export const api = {
  get<T>(path: string, options?: ReadOptions<T>) {
    return request<T>('GET', path, options);
  },
  post<T>(path: string, body: unknown, options?: RequestOptions) {
    return request<T>('POST', path, options, body);
  },
};
