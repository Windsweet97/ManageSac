import { DEFAULT_TIME_ZONE, schoolDate } from 'shared';

export function schoolTimeZone() {
  return process.env.SCHOOL_TIME_ZONE || DEFAULT_TIME_ZONE;
}

export function schoolDateKey(value = new Date()) {
  return schoolDate(value, schoolTimeZone());
}

export function schoolDay(now = new Date()) {
  const timeZone = schoolTimeZone();
  return { date: schoolDate(now, timeZone), timeZone };
}
