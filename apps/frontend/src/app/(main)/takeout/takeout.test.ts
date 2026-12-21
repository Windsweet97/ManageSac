import { describe, expect, it } from 'vitest';
import { defaultMeal, schoolDate, validateRule, type RuleForm, type RuleType } from 'shared';
import { idempotencyKey, unknownWrite } from '@/lib/errors';
import { rulePayload, ruleSummary } from './takeout';

const base: RuleForm = {
  type: 'SINGLE_DAY',
  startDate: '2026-11-18',
  endDate: '',
  weekdays: [],
  meals: ['LUNCH'],
  note: '',
};
const validate = (patch: Partial<RuleForm> = {}) =>
  validateRule({ ...base, ...patch }, '2026-11-18', '2027-08-31');
describe('外卖规则摘要与校验', () => {
  it.each([
    ['SINGLE_DAY', '2026-11-18 · 午餐/晚餐'],
    ['DATE_RANGE', '2026-11-18 至 2027-08-31 · 午餐/晚餐'],
    ['WEEKLY', '每周二、四 · 午餐/晚餐 · 至 2027-08-31'],
    ['LONG_TERM', '长期 · 午餐/晚餐 · 2026-11-18 至 2027-08-31'],
  ])('%s 摘要保持日期、星期与餐次顺序', (type, expected) => {
    expect(
      ruleSummary({
        type: type as RuleType,
        startDate: base.startDate,
        endDate: '2027-08-31',
        weekdays: ['THURSDAY', 'TUESDAY'],
        meals: ['DINNER', 'LUNCH'],
      }),
    ).toBe(expected);
  });
  it.each([
    { startDate: '' },
    { startDate: '2026-02-30' },
    { startDate: '2026-11-17' },
    { startDate: '2027-09-01' },
    { type: 'DATE_RANGE' },
    { type: 'DATE_RANGE', endDate: '2026-11-17' },
    { type: 'DATE_RANGE', endDate: '2027-09-01' },
    { type: 'DATE_RANGE', endDate: '2027-02-30' },
    { type: 'WEEKLY', weekdays: [] },
    { weekdays: ['MONDAY'] },
    { type: 'LONG_TERM', weekdays: ['MONDAY'] },
    { type: 'WEEKLY', weekdays: ['MONDAY', 'MONDAY'] },
    { meals: [] },
    { meals: ['LUNCH', 'LUNCH'] },
    { note: '字'.repeat(201) },
    { endDate: '2026-11-19' },
    { type: 'LONG_TERM', endDate: '2027-07-01' },
  ])('拒绝无效组合 %j', (patch) => {
    expect(Object.keys(validate(patch as Partial<RuleForm>)).length).toBeGreaterThan(0);
  });
  it.each([
    {},
    { startDate: '2027-08-31' },
    { type: 'DATE_RANGE', endDate: '2026-11-18' },
    { type: 'DATE_RANGE', endDate: '2027-08-31' },
    { type: 'WEEKLY', weekdays: ['MONDAY'] },
    { type: 'WEEKLY', weekdays: ['MONDAY'], endDate: '2027-08-31' },
    { type: 'LONG_TERM' },
    { note: '字'.repeat(200) },
  ])('接受边界与各类型合法组合 %j', (patch) => {
    expect(validate(patch as Partial<RuleForm>)).toEqual({});
  });
  it('请求仅每周类型携带星期，长期不携带截止日期', () => {
    expect(rulePayload({ ...base, type: 'LONG_TERM' }, ['student'])).not.toHaveProperty('endDate');
    expect(rulePayload(base, ['student'])).not.toHaveProperty('weekdays');
    expect(
      rulePayload({ ...base, type: 'WEEKLY', weekdays: ['MONDAY'] }, ['student']),
    ).toMatchObject({ weekdays: ['MONDAY'] });
  });
  it.each([
    ['2026-11-18T02:29:59Z', 'BREAKFAST'],
    ['2026-11-18T02:30:00Z', 'LUNCH'],
    ['2026-11-18T07:29:59Z', 'LUNCH'],
    ['2026-11-18T07:30:00Z', 'DINNER'],
    ['2026-11-18T16:00:00Z', 'BREAKFAST'],
  ])('学校时刻 %s 默认餐次为 %s', (time, meal) => {
    expect(defaultMeal(new Date(time), 'Asia/Singapore')).toBe(meal);
  });
  it('异地客户端仍按服务端学校时区选餐次和自然日', () => {
    const now = new Date('2026-11-18T07:30:00Z');
    expect(defaultMeal(now, 'America/Los_Angeles')).toBe('DINNER');
    expect(schoolDate(now, 'America/Los_Angeles')).toBe('2026-11-17');
  });
  it('每次生成全新 UUID', () => {
    const keys = Array.from({ length: 20 }, () => idempotencyKey());
    expect(new Set(keys).size).toBe(20);
    keys.forEach((key) =>
      expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i),
    );
  });
  it.each([
    {},
    { response: { status: 500 } },
    { response: { status: 503 } },
    { response: { status: 408 } },
  ])('未知结果 %j 不可直接重发', (error) => {
    expect(unknownWrite(error)).toBe(true);
  });
  it.each([400, 403, 409, 422])('明确的 %s 错误可显示原文', (status) => {
    expect(unknownWrite({ response: { status } })).toBe(false);
  });
});
