import { BadRequestException } from '@nestjs/common';
import type { TakeoutMeal, TakeoutPermission } from '@prisma/client';
import { validDate, validateRule, weekdayAt } from 'shared';
import type { CreateTakeoutPermissionDto } from './dto/takeout.dto';

export function parseTakeoutDate(value: string) {
  if (!validDate(value)) throw new BadRequestException('日期必须为有效的 YYYY-MM-DD');
  return new Date(value + 'T00:00:00.000Z');
}

export function normalizeTakeoutRule(
  dto: CreateTakeoutPermissionDto,
  today: string,
  yearEnd: string,
) {
  const [error] = Object.values(validateRule(dto, today, yearEnd));
  if (error) throw new BadRequestException(error);
  const endKey = dto.type === 'SINGLE_DAY' ? dto.startDate : dto.endDate || yearEnd;
  return {
    type: dto.type,
    startDate: parseTakeoutDate(dto.startDate),
    endDate: parseTakeoutDate(endKey),
    weekdays: dto.weekdays ?? [],
    meals: dto.meals,
    note: dto.note?.trim() || null,
  };
}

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
    (rule.type !== 'WEEKLY' || rule.weekdays.includes(weekdayAt(date)))
  );
}
