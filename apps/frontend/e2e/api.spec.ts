import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { demoId, type Roster, type Today } from 'shared';

async function login(request: APIRequestContext, role: string) {
  const response = await request.post('/api/auth/dev-login', { data: { role } });
  expect(response.status()).toBe(200);
  const { accessToken } = await response.json();
  return { Authorization: 'Bearer ' + accessToken };
}

const base = '/api/takeout';

test('未登录响应不可缓存，回传请求编号，丢弃不合法编号', async ({ request }) => {
  const requestId = randomUUID();
  const response = await request.get(base + '/roster', { headers: { 'X-Request-Id': requestId } });
  expect(response.status()).toBe(401);
  expect(response.headers()['x-request-id']).toBe(requestId);
  expect(response.headers()['cache-control']).toContain('no-store');
  const next = await request.get(base + '/roster', { headers: { 'X-Request-Id': 'bad' } });
  expect(next.headers()['x-request-id']).toMatch(/^[a-f0-9-]{36}$/);
});

test('管理读写、门岗名单、分页参数与 DTO 白名单', async ({ request }) => {
  const admin = await login(request, 'ADMIN');
  const gate = await login(request, 'SECURITY_GUARD');
  const teacher = await login(request, 'Teacher');
  const get = (path: string, headers: Record<string, string>) =>
    request.get(base + path, { headers });
  for (const path of ['/overview', '/roster', '/students', '/academic-years', '/permissions']) {
    expect((await get(path, gate)).status()).toBe(403);
  }
  for (const params of ['?page=0', '?page=1.1', '?unknown=1', '?search=' + 'x'.repeat(121)]) {
    expect((await get('/roster' + params, teacher)).status()).toBe(400);
  }
  const roster: Roster = await (await get('/roster?search=B', teacher)).json();
  expect(roster.total).toBe(1);
  expect(roster.students[0].studentId).toBe(demoId(12));
  const headers = { 'Idempotency-Key': randomUUID() };
  const data = {
    studentIds: [demoId(12)],
    type: 'SINGLE_DAY',
    startDate: roster.date,
    meals: ['DINNER'],
  };
  const post = (user: Record<string, string>, extra: object = {}) =>
    request.post(base + '/permissions', {
      headers: { ...headers, ...user },
      data: { ...data, ...extra },
    });
  expect((await post(admin)).status()).toBe(403);
  expect((await post(teacher, { createdById: demoId(1) })).status()).toBe(400);
  expect((await post(teacher, { studentIds: [demoId(12), demoId(20)] })).status()).toBe(403);
  expect((await request.post(base + '/permissions', { headers: teacher, data })).status()).toBe(
    400,
  );
});

test('门岗字段白名单、旧日期拒绝、并发重放和同键冲突', async ({ request }) => {
  const gate = await login(request, 'SecurityGuard');
  let tag: string | undefined;
  const list = async (): Promise<Today> => {
    const response = await request.get(base + '/today?meal=BREAKFAST', {
      headers: { ...gate, ...(tag && { 'If-None-Match': tag }) },
    });
    expect(response.status()).toBe(200);
    expect(response.headers().etag).toBeTruthy();
    expect(response.headers().etag).not.toBe(tag);
    tag = response.headers().etag;
    return response.json();
  };
  const today = await list();
  const expired = await request.get(base + '/today?meal=BREAKFAST', {
    headers: { 'If-None-Match': tag! },
  });
  expect(expired.status()).toBe(401);
  expect(today.pending).toHaveLength(2);
  expect(Object.keys(today.pending[0]).sort()).toEqual([
    'confirmedAt',
    'confirmedByName',
    'homeroomClassName',
    'meal',
    'status',
    'studentId',
    'studentName',
  ]);
  const key = randomUUID();
  const post = (date: string, studentId = demoId(16)) =>
    request.post(base + '/pickups', {
      headers: { ...gate, 'Idempotency-Key': key, 'X-School-Date': date },
      data: { studentId, meal: today.meal },
    });
  expect((await post('2000-01-01')).status()).toBe(409);
  const [a, b] = await Promise.all([post(today.date), post(today.date)]);
  expect([a.status(), b.status()]).toEqual([201, 201]);
  const receipt = await a.json();
  expect(await b.json()).toEqual(receipt);
  expect((await post(today.date, demoId(11))).status()).toBe(409);
  const current = await list();
  expect(current.confirmed).toHaveLength(1);
  expect(current.confirmed[0].pickupId).toEqual(receipt.recordIds[0]);
  const undo = await request.post(base + '/pickups/' + receipt.recordIds[0] + '/void', {
    headers: { ...gate, 'Idempotency-Key': randomUUID() },
    data: {},
  });
  expect(undo.status()).toBe(200);
  expect((await list()).pending).toHaveLength(2);
});
