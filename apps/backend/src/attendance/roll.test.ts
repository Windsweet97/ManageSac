import { it, expect } from 'vitest';
import { closedDay, leaveCoverage } from './roll';
import { saieCalendar } from '../campus/school-calendar';
it('does not turn a partial leave into an all-day excuse', () => {
  const intervals = [{ from: '08:10', to: '09:30' }];
  expect(leaveCoverage('08:00', '08:01', intervals)).toBe('none');
  expect(leaveCoverage('08:20', '09:05', intervals)).toBe('full');
  expect(leaveCoverage('09:15', '10:00', intervals)).toBe('partial');
  expect(leaveCoverage('09:30', '10:15', intervals)).toBe('none');
  expect(leaveCoverage('09:15', '10:00', [...intervals, { from: '09:30', to: '10:00' }])).toBe(
    'full',
  );
});
it('uses the calendar for holiday closures and Sunday classes', () => {
  const closed = (day: string) =>
    closedDay(
      day,
      saieCalendar.filter((e) => e.start <= day && day <= e.end),
      true,
    );
  expect(closed('2026-10-01')).toBe(true);
  expect(closed('2026-10-04')).toBe(false);
  expect(closed('2026-11-01')).toBe(true);
  expect(closed('2026-11-26')).toBe(false);
  expect(closed('2027-01-02')).toBe(true);
});
