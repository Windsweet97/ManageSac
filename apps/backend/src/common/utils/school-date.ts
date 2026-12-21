/** 与请假、出勤一致：学校自然日使用配置时区，默认新加坡。 */
export function schoolTimeZone() {
  return process.env.SCHOOL_TIME_ZONE || 'Asia/Singapore';
}

export function schoolDateKey(value = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: schoolTimeZone(),
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(value)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
