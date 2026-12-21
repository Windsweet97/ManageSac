import type { Meal, Weekday } from './contracts';
import { weekdayOptions } from './contracts';

export const DEFAULT_TIME_ZONE = 'Asia/Singapore';

// 实际部署通常只有一个学校时区。换区时替换实例，避免为每一行重复构造 Intl。
function formatter(locale: string, options: Intl.DateTimeFormatOptions) {
  let cached: { zone: string; format: Intl.DateTimeFormat } | undefined;
  return (zone: string) => {
    if (cached?.zone !== zone) {
      cached = { zone, format: new Intl.DateTimeFormat(locale, { timeZone: zone, ...options }) };
    }
    return cached.format;
  };
}

const calendar = formatter('sv-SE', { year: 'numeric', month: '2-digit', day: '2-digit' });
const clock = formatter('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function schoolDate(value: Date | string, timeZone = DEFAULT_TIME_ZONE): string {
  return calendar(timeZone).format(new Date(value));
}

export function schoolTime(value: Date | string, timeZone: string): string {
  return clock(timeZone).format(new Date(value));
}

export function defaultMeal(now = new Date(), timeZone = DEFAULT_TIME_ZONE): Meal {
  const time = schoolTime(now, timeZone);
  return time < '10:30' ? 'BREAKFAST' : time < '15:30' ? 'LUNCH' : 'DINNER';
}

// 数据库 DATE 以 UTC 零点表示，切勿再次应用学校时区。
export function weekdayAt(date: Date): Weekday {
  return weekdayOptions[(date.getUTCDay() + 6) % 7].value;
}

export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
