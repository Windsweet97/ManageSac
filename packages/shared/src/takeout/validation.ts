import {
  MAX_NOTE_LENGTH,
  mealOptions,
  typeOptions,
  weekdayOptions,
  type RuleForm,
  type RuleInput,
} from './contracts';
import { validDate } from './calendar';

export type FormErrors = Partial<Record<keyof RuleForm, string>>;

function uniqueOptions(values: string[], options: readonly { value: string }[]) {
  return (
    Array.isArray(values) &&
    values.length <= options.length &&
    new Set(values).size === values.length &&
    values.every((value) => options.some((option) => option.value === value))
  );
}

export function validateRule(
  form: Omit<RuleInput, 'studentIds'>,
  today: string,
  yearEnd: string,
): FormErrors {
  const errors: FormErrors = {};
  if (!typeOptions.some(({ value }) => value === form.type)) errors.type = '规则类型无效';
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
  if (!form.meals?.length || !uniqueOptions(form.meals, mealOptions))
    errors.meals = '必须选择不重复的有效餐次';
  const weekdays = form.weekdays ?? [];
  if (
    !uniqueOptions(weekdays, weekdayOptions) ||
    (form.type === 'WEEKLY') !== Boolean(weekdays.length)
  )
    errors.weekdays = '仅每周规则必须选择不重复的有效星期';
  if (
    form.note !== undefined &&
    (typeof form.note !== 'string' || form.note.length > MAX_NOTE_LENGTH)
  )
    errors.note = '备注不能超过 200 字';
  return errors;
}
