import {
  mealOptions,
  weekdayOptions,
  type Permission,
  type RuleForm,
  type RuleInput,
} from 'shared';

export function ruleSummary(
  rule: Pick<Permission, 'type' | 'startDate' | 'endDate' | 'weekdays' | 'meals'>,
) {
  const meals = mealOptions
    .filter((item) => rule.meals.includes(item.value))
    .map((item) => item.label)
    .join('/');
  if (rule.type === 'SINGLE_DAY') return `${rule.startDate} · ${meals}`;
  if (rule.type === 'DATE_RANGE') return `${rule.startDate} 至 ${rule.endDate} · ${meals}`;
  if (rule.type === 'LONG_TERM') return `长期 · ${meals} · ${rule.startDate} 至 ${rule.endDate}`;
  const days = weekdayOptions
    .filter((item) => rule.weekdays.includes(item.value))
    .map((item) => item.label)
    .join('、');
  return `每周${days} · ${meals} · 至 ${rule.endDate}`;
}
export function rulePayload(form: RuleForm, studentIds: string[]): RuleInput {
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
