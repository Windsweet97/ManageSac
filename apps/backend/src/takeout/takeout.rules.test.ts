import { describe, expect, it } from 'vitest';
import { TakeoutMeal, TakeoutPermissionType, Weekday } from '@prisma/client';
import { normalizeTakeoutRule, parseTakeoutDate, takeoutRuleMatches } from './takeout.rules';
import { schoolDateKey } from '../common/utils/school-date';
import { CreateTakeoutPermissionDto } from './dto/takeout.dto';

const base: CreateTakeoutPermissionDto = {
  studentIds: ['学生'],
  type: 'SINGLE_DAY',
  startDate: '2026-11-18',
  meals: ['LUNCH'],
};
describe('外卖规则与学校自然日', () => {
  it.each(['2026-02-30', '2026-1-18', 'bad', '2026-13-01', '2026-00-01'])(
    '拒绝非法自然日 %s',
    (value) => expect(() => parseTakeoutDate(value)).toThrow(),
  );
  it.each([
    { startDate: '2026-11-17' },
    { type: 'DATE_RANGE' },
    { meals: [] },
    { meals: ['LUNCH', 'LUNCH'] },
    { meals: ['其他'] },
    { weekdays: ['MONDAY'] },
    { type: 'WEEKLY', weekdays: [] },
    { type: 'WEEKLY', weekdays: ['MONDAY', 'MONDAY'] },
    { type: 'WEEKLY', weekdays: ['其他'] },
    { type: '其他' },
    { note: 'a'.repeat(201) },
    { endDate: '2026-11-19' },
    { type: 'LONG_TERM', endDate: '2027-01-01' },
    { type: 'DATE_RANGE', endDate: '2026-11-17' },
    { type: 'DATE_RANGE', endDate: '2027-09-01' },
    { startDate: '2027-09-01' },
  ])('拒绝非法组合 %j', (patch) =>
    expect(() =>
      normalizeTakeoutRule(
        { ...base, ...patch } as CreateTakeoutPermissionDto,
        '2026-11-18',
        '2027-08-31',
      ),
    ).toThrow(),
  );
  it.each(['LONG_TERM', 'WEEKLY'] as const)('%s 未填结束日期固定到学年末', (type) => {
    const rule = normalizeTakeoutRule(
      { ...base, type, weekdays: type === 'WEEKLY' ? ['WEDNESDAY'] : [], note: '  备注  ' },
      '2026-11-18',
      '2027-08-31',
    );
    expect(rule.endDate).toEqual(parseTakeoutDate('2027-08-31'));
    expect(rule.note).toBe('备注');
  });
  it('允许学年最后一天，拒绝越界一天；接受闰日', () => {
    expect(
      normalizeTakeoutRule({ ...base, startDate: '2027-08-31' }, '2026-11-18', '2027-08-31')
        .endDate,
    ).toEqual(parseTakeoutDate('2027-08-31'));
    expect(parseTakeoutDate('2028-02-29').toISOString()).toContain('2028-02-29');
  });
  it('显式区间与每周结束日期保持原值', () => {
    for (const type of ['DATE_RANGE', 'WEEKLY'] as const)
      expect(
        normalizeTakeoutRule(
          { ...base, type, endDate: '2026-11-20', weekdays: type === 'WEEKLY' ? ['FRIDAY'] : [] },
          '2026-11-18',
          '2027-08-31',
        ).endDate,
      ).toEqual(parseTakeoutDate('2026-11-20'));
  });
  for (const type of Object.values(TakeoutPermissionType))
    for (let weekday = 0; weekday < 7; weekday++)
      for (const meal of Object.values(TakeoutMeal)) {
        it(`${type} × 星期 ${weekday} × ${meal} 独立命中`, () => {
          const date = new Date(Date.UTC(2026, 10, 15 + weekday));
          const days: Weekday[] = [
            'SUNDAY',
            'MONDAY',
            'TUESDAY',
            'WEDNESDAY',
            'THURSDAY',
            'FRIDAY',
            'SATURDAY',
          ];
          const rule = {
            status: 'ACTIVE' as const,
            type,
            startDate: date,
            endDate: date,
            weekdays: [days[weekday]],
            meals: [meal],
          };
          expect(takeoutRuleMatches(rule, date, meal)).toBe(true);
          expect(takeoutRuleMatches({ ...rule, status: 'REVOKED' }, date, meal)).toBe(false);
          expect(takeoutRuleMatches({ ...rule, meals: [] }, date, meal)).toBe(false);
          expect(takeoutRuleMatches(rule, new Date(date.getTime() + 86400000), meal)).toBe(false);
          if (type === 'WEEKLY')
            expect(
              takeoutRuleMatches({ ...rule, weekdays: [days[(weekday + 1) % 7]] }, date, meal),
            ).toBe(false);
        });
      }
  it('学校日期跨 UTC 午夜边界且可配置', () => {
    const old = process.env.SCHOOL_TIME_ZONE;
    try {
      process.env.SCHOOL_TIME_ZONE = 'Asia/Singapore';
      expect(schoolDateKey(new Date('2026-11-17T16:01:00Z'))).toBe('2026-11-18');
      process.env.SCHOOL_TIME_ZONE = 'America/Los_Angeles';
      expect(schoolDateKey(new Date('2026-11-18T01:00:00Z'))).toBe('2026-11-17');
    } finally {
      if (old === undefined) delete process.env.SCHOOL_TIME_ZONE;
      else process.env.SCHOOL_TIME_ZONE = old;
    }
  });
});
