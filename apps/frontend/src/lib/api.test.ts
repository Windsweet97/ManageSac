import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore, type LoginResult } from '@/store/auth';
import { api, withQuery } from './api';
import { apiError } from './errors';

function session(id: string): LoginResult {
  return {
    user: { id, email: id + '@example.invalid', role: 'Teacher' },
    accessToken: 'token-' + id,
    expiresIn: 3600,
  };
}

const fetchMock = vi.fn<Parameters<typeof fetch>, ReturnType<typeof fetch>>();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  useAuthStore.getState().signIn(session('A'));
});
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  useAuthStore.getState().clear();
});

describe('同源接口客户端', () => {
  it('编码姓名，跳过空筛选，普通请求携带发起时的身份', async () => {
    expect(withQuery('/roster', { search: 'A&苏', page: 2, unused: '', skip: undefined })).toBe(
      '/roster?search=A%26%E8%8B%8F&page=2',
    );
    fetchMock.mockResolvedValue(Response.json({ ok: true }));
    const response = await api.get('/students', { params: { page: 2 } });
    expect(response.data).toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/students?page=2',
      expect.objectContaining({
        method: 'GET',
        cache: 'no-store',
        headers: expect.objectContaining({ Authorization: 'Bearer token-A' }),
      }),
    );
  });
  it('切换登录不提交旧令牌，即使失败也不清空当前身份', async () => {
    fetchMock.mockResolvedValue(new Response('未授权', { status: 401 }));
    await expect(api.post('/auth/dev-login', { role: 'Admin' })).rejects.toThrow('HTTP 401');
    expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty('Authorization');
    expect(useAuthStore.getState().user?.id).toBe('A');
  });
  it('延迟到达的 401 不会清理新身份，同一身份过期则清理', async () => {
    fetchMock.mockImplementation(async () => Response.json({ message: '过期' }, { status: 401 }));
    const delayed = api.get('/slow');
    useAuthStore.getState().signIn(session('B'));
    await expect(delayed).rejects.toThrow();
    expect(useAuthStore.getState().user?.id).toBe('B');
    await expect(api.get('/expired')).rejects.toThrow();
    expect(useAuthStore.getState().user).toBeNull();
  });
  it('保留请求编号与 DTO 错误，不重试写入', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        { message: ['日期错误', '餐次错误'] },
        { status: 400, headers: { 'X-Request-Id': 'test' } },
      ),
    );
    expect(await api.post('/permissions', {}).catch(apiError)).toEqual({
      status: 400,
      message: '日期错误；餐次错误',
      requestId: 'test',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('条件读取遇到 304 复用同一份内存数据，200 立即替换', async () => {
    const tag = 'W/"first"';
    fetchMock
      .mockResolvedValueOnce(Response.json({ total: 1 }, { headers: { ETag: tag } }))
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockResolvedValueOnce(Response.json({ total: 2 }, { headers: { ETag: '"next"' } }));
    const previous = await api.get<{ total: number }>('/today');
    expect(previous.etag).toBe(tag);
    expect(await api.get('/today', { previous })).toBe(previous);
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      cache: 'no-store',
      headers: { 'If-None-Match': tag, 'Cache-Control': 'no-store' },
    });
    expect((await api.get('/today', { previous })).data.total).toBe(2);
  });

  it('无本地版本的 304 和权限失效均不能恢复旧数据', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    await expect(api.get('/today')).rejects.toThrow('HTTP 304');
    const previous = { etag: '"before"', data: { total: 1 } };
    await expect(api.get('/today', { previous })).rejects.toThrow('HTTP 403');
  });
});
