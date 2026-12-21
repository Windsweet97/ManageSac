// Only run on a disposable seeded development database.
import assert from 'node:assert/strict';
const tokens = {};
const uid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
async function call(n, path = '', body, status = body ? 201 : 200) {
  const res = await fetch(
    'http://localhost:3001/api/' +
      (path === 'login'
        ? 'auth/dev-login'
        : path.startsWith('/attendance')
          ? path.slice(1)
          : 'campus' + path),
    {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tokens[n] },
      body: JSON.stringify(body),
    },
  );
  const value = await res.json();
  assert.equal(res.status, status, JSON.stringify(value));
  return value;
}
for (const n of [1, 4, 5, 6, 7, 9, 11, 12])
  tokens[n] = (await call(n, 'login', { userId: uid(n) }, 200)).accessToken;
const local = (offset) => new Date(Date.now() + (480 + offset) * 60000).toISOString().slice(0, 16);
const studentId = uid(11);
const data = { 開始: local(-15), 結束: local(60), 假別: '病假', 去向: '診所', 事由: 'private' };
await call(7, '/leave', { studentId, data }, 403);
await call(12, '/leave', { studentId: uid(12), data }, 400);
const { id } = await call(11, '/leave', { studentId, data });
await call(11, '/leave', { studentId, data }, 409);
const change = (n, state, revision, status) => call(n, '/leave/' + id, { state, revision }, status);
await change(1, '已批准', 0, 403);
await change(6, '待班主任審批', 0);
await change(5, '待行政審批', 1, 403);
await change(4, '待行政審批', 1);
await change(4, '待行政審批', 1, 409);
await change(1, '已批准', 2);
const linked = await call(11, '/attendance?date=' + local(0).slice(0, 10));
const arrival = linked.rows.find((row) => row.slot === 'arrival');
if (data.開始 <= linked.date + 'T08:00' && data.結束 >= linked.date + 'T08:01')
  assert.equal(arrival.coverage, 'full');
const gate = await call(9);
assert.equal(gate.rows.find((r) => r.id === id).data.事由, undefined);
assert.equal(gate.modules.length, 1);
await change(9, '已離校', 3);
await change(9, '已返校', 4);
assert.ok(!(await call(9)).rows.some((r) => r.id === id));
assert.equal((await call(11)).rows.find((r) => r.id === id).history.length, 6);
console.log('Leave workflow passed');
await call(11, '/exchange/managebac', undefined, 403);
for (const provider of ['managebac', 'feishu', 'lark']) {
  const feed = await call(1, '/exchange/' + provider);
  assert.ok(feed.items.some((r) => r.id === id));
  assert.ok(!JSON.stringify(feed).includes('private'));
}
const add = (n, kind, data, status) => call(n, '/' + kind, { studentId, data }, status);
const schedule = {
  開始: local(20),
  結束: local(50),
  任課教師: 'A',
  地點: '102',
  課程或活動: 'English',
};
await add(4, 'schedule', schedule);
await add(4, 'schedule', schedule, 409);
const lessons = (await call(11, '/attendance?date=' + schedule.開始.slice(0, 10))).rows;
assert.ok(lessons.some((r) => r.course === 'English' && !r.template));
const checkDay = '2026-09-15';
const testLeave = await call(7, '/leave', {
  studentId: uid(16),
  data: { ...data, 開始: checkDay + 'T09:00' },
});
const session = async (slot) =>
  (await call(5, '/attendance?date=' + checkDay)).rows.find(
    (r) => r.studentId === uid(16) && r.slot === slot,
  );
assert.equal((await session('09:15')).coverage, 'none');
await call(5, '/leave/' + testLeave.id, { revision: 0, state: '待行政審批' });
await call(1, '/leave/' + testLeave.id, { revision: 1, state: '已批准' });
assert.equal((await session('arrival')).coverage, 'none');
assert.equal((await session('08:20')).coverage, 'partial');
const excused = await session('09:15');
assert.equal(excused.status, 'leave');
await call(
  5,
  '/attendance/batch',
  {
    date: checkDay,
    changes: [{ studentId: uid(16), slot: '09:15', version: excused.version, mark: 'absent' }],
  },
  400,
);
await call(7, '/leave/' + testLeave.id, { revision: 2, state: '已撤回' });
assert.equal((await session('09:15')).status, 'pending');
const date = '2026-09-14';
const roll = async (n, d = date) => call(n, '/attendance?date=' + d);
const first = (await roll(4)).rows.find(
  (row) => row.studentId === studentId && row.slot === '08:20',
);
assert.ok(first.template);
const batch = {
  date,
  changes: [{ studentId, slot: first.slot, version: first.version, mark: 'present' }],
};
await call(5, '/attendance/batch', batch, 403);
await call(6, '/attendance/batch', batch, 403);
await call(4, '/attendance/batch', batch);
await call(4, '/attendance/batch', batch, 409);
const recorded = (await roll(6)).rows.find((row) => row.slot === first.slot);
assert.equal(recorded.status, 'present');
assert.equal((await roll(11)).rows.find((row) => row.slot === 'arrival').status, 'pending');
await call(
  4,
  '/attendance/batch',
  { date, changes: [{ studentId, slot: first.slot, version: recorded.version, mark: 'late' }] },
  400,
);
await call(4, '/attendance/batch', {
  date,
  changes: [
    { studentId, slot: first.slot, version: recorded.version, mark: 'late', note: 'checked' },
  ],
});
assert.equal((await roll(11)).rows.find((row) => row.slot === first.slot).history.length, 2);
const holiday = await roll(4, '2026-10-01');
assert.ok(holiday.closed);
assert.equal(holiday.rows[0].status, 'closed');
await call(
  4,
  '/attendance/batch',
  {
    date: holiday.date,
    changes: [
      {
        studentId: holiday.rows[0].studentId,
        slot: 'arrival',
        version: holiday.rows[0].version,
        mark: 'absent',
      },
    ],
  },
  400,
);
const face = { eventId: 'arrival-001', studentId, date, slot: 'arrival', observedAt: '08:05' };
await call(1, '/import/face-terminal/attendance', face);
assert.equal((await call(1, '/attendance/import/face-terminal', face)).duplicate, true);
assert.equal((await roll(11)).rows.find((row) => row.slot === 'arrival').status, 'late');
await call(1, '/attendance/import/managebac', {
  eventId: 'mb-1',
  date,
  studentId,
  slot: '09:15',
  mark: 'absent',
});
assert.equal((await roll(11)).rows.find((row) => row.slot === '09:15').status, 'absent');
console.log('Attendance checks passed');
const hw = await add(4, 'homework', { 題目: '1', 科目: 'Math', 要求: '1+1', 截止: local(20) });
await call(11, '/homework/' + hw.id, { state: '已提交', revision: 0, note: '2' });
await call(4, '/homework/' + hw.id, { state: '已批閱', revision: 1, note: '正確' });
await add(1, 'notice', {
  標題: '活動',
  內容: '測試',
  渠道: 'LED',
  開始: local(-10),
  結束: local(10),
});
assert.ok((await call(1, '/exchange/led')).items.length);
await add(11, 'transcript', { 學期: '2026', 語言: '英文', 用途: '申請' });
await add(1, 'tuition', { 項目: '學費', 金額: '100', 幣別: 'CNY', 到期: local(0).slice(0, 10) });
await add(11, 'uniform', { 款式: '夏季', 尺碼: 'L', 數量: '2' });
await add(11, 'cafe', { 餐飲: '拿鐵', 取餐: local(20), 數量: '1' });
await add(11, 'card', { 服務: '新辦', 說明: '入學' });
await add(1, 'ledger', { 類別: '充值', 金額: '20', 交易編號: '001' });
await add(1, 'ledger', { 類別: '飲水', 金額: '21', 交易編號: '002' }, 409);
await add(1, 'ledger', { 類別: '飲水', 金額: '1', 交易編號: '002' });
await add(11, 'study', { 單字: 'blue', 釋義: '藍色', 例句: 'Blue sky' });
await add(4, 'corner', { 主題: '會議', 內容: '週二' });
assert.ok(!(await call(11)).rows.some((x) => x.kind === 'corner'));
console.log('Campus modules passed');
await call(4, '/import/managebac/schedule', { studentId, data: schedule }, 403);
await call(1, '/import/managebac/schedule', {
  studentId,
  data: { ...schedule, 開始: local(100), 結束: local(200) },
});
console.log('Import checks passed');
const bulletin = {
  開始: local(-20),
  結束: local(30),
  標題: 'School news',
  內容: 'Welcome',
  渠道: '全校',
};
const weekly = {
  ...bulletin,
  週報連結: 'https://test.feishu.cn/wiki/Example123?token=removed',
  通知: '#section1',
};
await call(11, '/notice', { data: bulletin }, 403);
await call(4, '/import/feishu/weekly', { data: weekly }, 403);
await call(
  1,
  '/import/feishu/weekly',
  { data: { ...weekly, 週報連結: 'https://feishu.cn.invalid/wiki/Example123' } },
  400,
);
const published = await call(1, '/notice', { data: bulletin });
await call(1, '/notice', { data: { ...bulletin, 開始: local(10), 標題: 'Future' } });
const imported = await Promise.all(
  ['feishu', 'lark'].map((source) => call(1, '/import/' + source + '/weekly', { data: weekly })),
);
assert.equal(imported[0].id, imported[1].id);
const feed = await call(11, '/announcements');
assert.equal(feed.items.length, 2);
assert.equal(
  feed.items.find((item) => item.reportUrl).sections[0].url,
  'https://test.feishu.cn/wiki/Example123#section1',
);
await call(1, '/notice/' + published.id, { revision: 0, state: '已撤下' });
assert.equal((await call(6, '/announcements')).items.length, 1);
console.log('School announcement checks passed');
const school = await call(11, '/calendar');
assert.equal(school.source, 'SAIE');
assert.equal(school.events.filter((e) => e.start === '2026-10-30').length, 2);
const endpoint = '/import/managebac/calendar';
const testEvent = {
  id: 'sample1',
  start: '2027-02-15',
  end: '2027-02-16',
  type: 'campus',
  zh: '測試',
  en: 'Test',
};
await call(11, endpoint, { events: [testEvent] }, 403);
await call(1, endpoint, { events: [{ ...testEvent, start: '2027-02-30' }] }, 400);
await call(1, endpoint, { events: [testEvent, testEvent] }, 400);
await call(1, endpoint, { events: [testEvent] });
await call(1, endpoint, { events: [] }, 400);
const updated = await call(6, '/calendar');
assert.equal(updated.source, 'ManageBac');
assert.deepEqual(updated.events, [testEvent]);
console.log('Calendar checks passed');
