import { BadRequestException } from '@nestjs/common';
import { eventTypes, type CalendarEntry, type CalendarType } from 'shared';
function event(
  start: string,
  type: CalendarType,
  zh: string,
  en: string,
  end = start,
): CalendarEntry {
  return { id: start + '-' + type, start, end, type, zh, en };
}
export const saieCalendar = [
  event('2026-08-03', 'campus', '新教師到校', 'New teachers arrive'),
  event('2026-08-06', 'campus', '教職員返校（對象待確認）', 'Staff return · group to confirm'),
  event('2026-08-10', 'campus', '全體教師返校', 'All teachers return'),
  event('2026-08-16', 'campus', '學生報到', 'Student registration'),
  event('2026-08-17', 'teaching', '開學上課', 'Classes begin'),
  event('2026-09-02', 'teaching', '摸底測試', 'MAP testing', '2026-09-04'),
  event('2026-09-10', 'festival', '教師節', 'Teachers’ Day'),
  event(
    '2026-09-25',
    'holiday',
    '中秋及國慶假期',
    'Mid-Autumn and National Day break',
    '2026-10-03',
  ),
  event('2026-10-01', 'holiday', '國慶日', 'National Day'),
  event('2026-10-04', 'teaching', '復課', 'Classes resume'),
  event('2026-10-21', 'teaching', '期中考試', 'Midterm exams', '2026-10-23'),
  event('2026-10-30', 'conference', '家長會', 'Parent–teacher conferences'),
  event('2026-10-30', 'activity', '萬聖節活動', 'Halloween party'),
  event('2026-11-01', 'festival', '萬聖節（校曆標示）', 'Halloween · school calendar date'),
  event('2026-11-26', 'festival', '感恩節', 'Thanksgiving'),
  event('2026-12-19', 'holiday', '聖誕假期', 'Christmas break', '2027-01-03'),
  event('2026-12-25', 'holiday', '聖誕節', 'Christmas Day'),
  event('2027-01-01', 'holiday', '元旦', 'New Year’s Day'),
  event('2027-01-04', 'campus', '返校復課', 'Classes resume'),
  event('2027-01-11', 'teaching', '第一學期期末考試', 'Semester 1 finals', '2027-01-13'),
  event('2027-01-16', 'conference', '家長會', 'Parent–teacher conferences'),
  event('2027-01-18', 'campus', '第二學期開始', 'Semester 2 begins'),
  event('2027-01-25', 'holiday', '春節假期', 'Lunar New Year break', '2027-02-14'),
  event('2027-02-06', 'holiday', '農曆新年', 'Lunar New Year'),
  event('2027-02-15', 'campus', '返校復課', 'Classes resume'),
  event('2027-03-19', 'activity', '校園活動（名稱待確認）', 'Campus event · title to confirm'),
  event('2027-04-05', 'holiday', '清明節', 'Qingming Festival'),
  event('2027-04-07', 'teaching', '期中考試', 'Midterm exams', '2027-04-09'),
  event('2027-04-16', 'conference', '家長會', 'Parent–teacher conferences'),
  event('2027-05-01', 'holiday', '勞動節假期', 'Labour Day break', '2027-05-03'),
  event('2027-05-19', 'teaching', '摸底測試', 'MAP testing', '2027-05-21'),
  event('2027-05-27', 'activity', '畢業典禮', 'Graduation ceremony'),
  event('2027-06-09', 'holiday', '端午節', 'Dragon Boat Festival'),
  event('2027-06-10', 'teaching', '第二學期期末考試', 'Semester 2 finals', '2027-06-12'),
  event('2027-06-13', 'conference', '家長會', 'Parent–teacher conferences'),
];
function validDate(x: unknown): x is string {
  return (
    typeof x === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(x) &&
    x >= '2026-08-01' &&
    x <= '2027-06-30' &&
    Number.isFinite(Date.parse(x)) &&
    new Date(x).toISOString().slice(0, 10) === x
  );
}
export function parseCalendar(input: unknown): CalendarEntry[] {
  const invalid = () => new BadRequestException('Invalid 2026–27 calendar snapshot');
  if (!Array.isArray(input) || !input.length || input.length > 300) throw invalid();
  const ids = new Set<string>();
  return input.map((row) => {
    const { id, start, end, type, zh, en } = row ?? {};
    if (
      typeof id !== 'string' ||
      !/^[\w.-]{1,100}$/.test(id) ||
      ids.has(id) ||
      !validDate(start) ||
      !validDate(end) ||
      start > end ||
      !eventTypes.includes(type) ||
      ![zh, en].every((v) => typeof v === 'string' && v.trim() && v.length <= 120)
    )
      throw invalid();
    ids.add(id);
    return { id, start, end, type, zh: zh.trim(), en: en.trim() };
  });
}
