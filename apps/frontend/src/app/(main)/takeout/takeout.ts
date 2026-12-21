export const mealOptions = [
  { value: 'BREAKFAST', label: '早餐' },
  { value: 'LUNCH', label: '午餐' },
  { value: 'DINNER', label: '晚餐' },
] as const;
export const weekdayOptions = [
  { value: 'MONDAY', label: '一' },
  { value: 'TUESDAY', label: '二' },
  { value: 'WEDNESDAY', label: '三' },
  { value: 'THURSDAY', label: '四' },
  { value: 'FRIDAY', label: '五' },
  { value: 'SATURDAY', label: '六' },
  { value: 'SUNDAY', label: '日' },
] as const;
export const typeOptions = [
  { value: 'SINGLE_DAY', label: '当天 / 单日' },
  { value: 'DATE_RANGE', label: '日期区间' },
  { value: 'WEEKLY', label: '每周固定' },
  { value: 'LONG_TERM', label: '长期' },
] as const;
export type Meal = (typeof mealOptions)[number]['value'];
export type Weekday = (typeof weekdayOptions)[number]['value'];
export type RuleType = (typeof typeOptions)[number]['value'];
export interface Permission {
  id: string;
  studentId: string;
  type: RuleType;
  startDate: string;
  endDate: string;
  weekdays: Weekday[];
  meals: Meal[];
  status: 'ACTIVE' | 'REVOKED';
  note: string | null;
  createdByName?: string;
  revokedByName?: string | null;
  createdAt: string;
  revokedAt: string | null;
}
export interface Student {
  studentId: string;
  studentName: string;
  homeroomClassName: string | null;
  manageable: boolean;
  permissions: Permission[];
}
export interface Pickup extends Omit<Student, 'manageable' | 'permissions'> {
  meal: Meal;
  status: 'PENDING' | 'CONFIRMED';
  pickupId?: string;
  confirmedAt: string | null;
  confirmedByName: string | null;
}
export interface Today {
  date: string;
  timeZone: string;
  meal: Meal;
  pending: Pickup[];
  confirmed: Pickup[];
}
export interface AcademicYear {
  id: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  status: string;
}
export interface RuleForm {
  type: RuleType;
  startDate: string;
  endDate: string;
  weekdays: Weekday[];
  meals: Meal[];
  note: string;
}
export type FormErrors = Partial<Record<keyof RuleForm, string>>;

export function schoolDate(value: Date | string, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function defaultMeal(now = new Date(), timeZone = 'Asia/Singapore'): Meal {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((part) => [part.type, part.value]),
  );
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  return minutes < 630 ? 'BREAKFAST' : minutes < 930 ? 'LUNCH' : 'DINNER';
}
export function ruleSummary(
  rule: Pick<Permission, 'type' | 'startDate' | 'endDate' | 'weekdays' | 'meals'>,
) {
  const meals = mealOptions
    .filter((item) => rule.meals.includes(item.value))
    .map((item) => item.label)
    .join('/');
  if (rule.type === 'SINGLE_DAY') return `${rule.startDate} · ${meals}`;
  if (rule.type === 'DATE_RANGE') return `${rule.startDate} 至 ${rule.endDate} · ${meals}`;
  if (rule.type === 'LONG_TERM') return `长期 · ${meals} · ${rule.startDate} 起至 ${rule.endDate}`;
  const days = weekdayOptions
    .filter((item) => rule.weekdays.includes(item.value))
    .map((item) => item.label)
    .join('、');
  return `每周${days} · ${meals} · 至 ${rule.endDate}`;
}
export function validDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}
export function validateRule(form: RuleForm, today: string, yearEnd: string): FormErrors {
  const errors: FormErrors = {};
  if (!typeOptions.some((item) => item.value === form.type)) errors.type = '规则类型无效';
  if (!validDate(form.startDate)) errors.startDate = '请选择有效的开始日期';
  else if (form.startDate < today || form.startDate > yearEnd)
    errors.startDate = '日期必须从今天起且不超过当前学年结束日';
  if (form.type === 'DATE_RANGE' && !form.endDate) errors.endDate = '日期区间必须填写结束日期';
  if (form.endDate) {
    if (!validDate(form.endDate)) errors.endDate = '请选择有效的结束日期';
    else if (form.endDate < form.startDate || form.endDate > yearEnd)
      errors.endDate = '结束日期不得早于开始日期或晚于当前学年结束日';
    if (
      (form.type === 'SINGLE_DAY' && form.endDate !== form.startDate) ||
      (form.type === 'LONG_TERM' && form.endDate !== yearEnd)
    )
      errors.endDate = '结束日期与规则类型不一致';
  }
  if (
    !form.meals.length ||
    new Set(form.meals).size !== form.meals.length ||
    form.meals.some((value) => !mealOptions.some((item) => item.value === value))
  )
    errors.meals = '必须选择不重复的有效餐次';
  if (
    new Set(form.weekdays).size !== form.weekdays.length ||
    form.weekdays.some((value) => !weekdayOptions.some((item) => item.value === value)) ||
    (form.type === 'WEEKLY' ? !form.weekdays.length : !!form.weekdays.length)
  )
    errors.weekdays = '仅每周规则必须选择不重复的有效星期';
  if (form.note.length > 200) errors.note = '备注不能超过 200 字';
  return errors;
}
export function rulePayload(form: RuleForm, studentIds: string[]) {
  return {
    studentIds,
    type: form.type,
    startDate: form.startDate,
    ...(['DATE_RANGE', 'WEEKLY'].includes(form.type) && form.endDate
      ? { endDate: form.endDate }
      : {}),
    ...(form.type === 'WEEKLY' ? { weekdays: form.weekdays } : {}),
    meals: form.meals,
    ...(form.note ? { note: form.note } : {}),
  };
}
export function idempotencyKey() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export function apiError(error: unknown) {
  const response = (
    error as {
      response?: {
        status?: number;
        data?: { message?: string | string[] };
        headers?: Record<string, string>;
      };
    }
  )?.response;
  const message = response?.data?.message;
  return {
    status: response?.status,
    message: Array.isArray(message) ? message.join('；') : message || '请求失败，请稍后重试',
    requestId: response?.headers?.['x-request-id'],
  };
}
export function unknownWrite(error: unknown) {
  const { status } = apiError(error);
  return !status || status >= 500 || status === 408;
}
