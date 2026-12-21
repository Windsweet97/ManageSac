export const eventTypes = [
  'teaching',
  'campus',
  'activity',
  'conference',
  'holiday',
  'festival',
] as const;
export type CalendarType = (typeof eventTypes)[number];
export type CalendarEntry = {
  id: string;
  start: string;
  end: string;
  type: CalendarType;
  zh: string;
  en: string;
};
export interface SchoolCalendar {
  today: string;
  zone: string;
  source: 'SAIE' | 'ManageBac';
  events: CalendarEntry[];
}
export const schoolMonths = [
  '2026-08',
  '2026-09',
  '2026-10',
  '2026-11',
  '2026-12',
  '2027-01',
  '2027-02',
  '2027-03',
  '2027-04',
  '2027-05',
  '2027-06',
];
export const teachingDays = [11, 18, 21, 21, 14, 16, 10, 23, 21, 20, 10];
// W0 is the staff preparation week. Breaks do not advance the teaching week.
export function teachingWeek(day: string) {
  for (const [start, first, count] of [
    ['2026-08-10', 0, 7],
    ['2026-10-05', 8, 11],
    ['2027-01-04', 19, 3],
    ['2027-02-15', 22, 17],
  ] as const) {
    const offset = Math.floor((Date.parse(day) - Date.parse(start)) / 604800000);
    if (offset >= 0 && offset < count) return first + offset;
  }
  return day >= '2026-10-01' && day <= '2026-10-04' ? 7 : null;
}
