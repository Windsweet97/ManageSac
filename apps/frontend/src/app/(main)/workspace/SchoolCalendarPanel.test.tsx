import { expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { teachingDays, teachingWeek, type SchoolCalendar } from 'shared';
import { CalendarView } from './SchoolCalendarPanel';
it('counts weeks around school breaks', () => {
  expect(teachingDays.reduce((a, b) => a + b, 0)).toBe(185);
  expect(
    [
      '2026-08-17',
      '2026-10-05',
      '2026-12-18',
      '2026-12-28',
      '2027-01-04',
      '2027-02-15',
      '2027-06-13',
    ].map(teachingWeek),
  ).toEqual([1, 8, 18, null, 19, 22, 38]);
});
it('keeps a cross-year holiday visible in both months', () => {
  const calendar: SchoolCalendar = {
    today: '2026-12-22',
    source: 'SAIE',
    zone: 'Asia/Singapore',
    events: [
      {
        id: '1',
        type: 'holiday',
        start: '2026-12-19',
        end: '2027-01-03',
        zh: '聖誕假期',
        en: 'Christmas break',
      },
    ],
  };
  render(<CalendarView calendar={calendar} />);
  fireEvent.click(screen.getByText('查看校曆'));
  expect(screen.getByText('聖誕假期')).toBeVisible();
  fireEvent.click(screen.getByLabelText('下個月'));
  fireEvent.click(screen.getByLabelText('2027-01-03 · 聖誕假期'));
  expect(screen.getByText('聖誕假期')).toBeVisible();
  fireEvent.click(screen.getByLabelText('2027-01-04'));
  expect(screen.getByText('校曆沒有標記事項')).toBeVisible();
});
