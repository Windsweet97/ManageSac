import { BadRequestException } from '@nestjs/common';
import { TakeoutMeal, TakeoutPermission, TakeoutPermissionType, Weekday } from '@prisma/client';
import { CreateTakeoutPermissionDto } from './dto/takeout.dto';

export function parseTakeoutDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new BadRequestException('日期必须为有效的 YYYY-MM-DD');
  }
  return date;
}

// 新模块照此编写：把日期和组合约束放入纯函数，逐项测试边界。
export function normalizeTakeoutRule(
  dto: CreateTakeoutPermissionDto,
  today: string,
  yearEnd: string,
) {
  const startDate = parseTakeoutDate(dto.startDate);
  if (!Object.values(TakeoutPermissionType).includes(dto.type))
    throw new BadRequestException('规则类型无效');
  const weekdays = dto.weekdays ?? [];
  if (
    !dto.meals?.length ||
    dto.meals.some((meal) => !Object.values(TakeoutMeal).includes(meal)) ||
    new Set(dto.meals).size !== dto.meals.length
  ) {
    throw new BadRequestException('必须选择不重复的有效餐次');
  }
  if (
    weekdays.some((day) => !Object.values(Weekday).includes(day)) ||
    new Set(weekdays).size !== weekdays.length ||
    (dto.type === 'WEEKLY' ? !weekdays.length : !!weekdays.length)
  )
    throw new BadRequestException('仅每周规则必须选择不重复的有效星期');
  if (dto.note !== undefined && (typeof dto.note !== 'string' || dto.note.length > 200))
    throw new BadRequestException('备注不能超过 200 字');
  if (dto.type === 'DATE_RANGE' && !dto.endDate)
    throw new BadRequestException('日期区间必须填写结束日期');
  const endKey =
    dto.type === 'SINGLE_DAY'
      ? dto.startDate
      : dto.type === 'LONG_TERM'
        ? yearEnd
        : (dto.endDate ?? yearEnd);
  if (
    (dto.type === 'SINGLE_DAY' && dto.endDate && dto.endDate !== dto.startDate) ||
    (dto.type === 'LONG_TERM' && dto.endDate && dto.endDate !== yearEnd)
  )
    throw new BadRequestException('结束日期与规则类型不一致');
  const endDate = parseTakeoutDate(endKey);
  if (dto.startDate < today || endKey < dto.startDate || endKey > yearEnd)
    throw new BadRequestException('日期必须从今天起且不超过当前学年结束日');
  return {
    type: dto.type,
    startDate,
    endDate,
    weekdays,
    meals: dto.meals,
    note: dto.note?.trim() || null,
  };
}

const WEEKDAYS: Weekday[] = [
  'SUNDAY',
  'MONDAY',
  'TUESDAY',
  'WEDNESDAY',
  'THURSDAY',
  'FRIDAY',
  'SATURDAY',
];
export function takeoutRuleMatches(
  rule: Pick<TakeoutPermission, 'status' | 'type' | 'startDate' | 'endDate' | 'weekdays' | 'meals'>,
  date: Date,
  meal: TakeoutMeal,
) {
  return (
    rule.status === 'ACTIVE' &&
    rule.startDate <= date &&
    rule.endDate >= date &&
    rule.meals.includes(meal) &&
    (rule.type !== 'WEEKLY' || rule.weekdays.includes(WEEKDAYS[date.getUTCDay()]))
  );
}
