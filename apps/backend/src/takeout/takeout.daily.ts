import { BadRequestException } from '@nestjs/common';
import { TakeoutMeal, type Prisma } from '@prisma/client';
import { defaultMeal, mealOptions, type Overview, type Today } from 'shared';
import { schoolDay } from '../common/utils/school-date';
import type { Access } from './takeout.access';
import { displayName } from './takeout.projection';
import { countMeals, pickupRows } from './takeout.queries';

type Db = Prisma.TransactionClient;

export function validateMeal(meal: TakeoutMeal) {
  if (!Object.values(TakeoutMeal).includes(meal)) throw new BadRequestException('餐次无效');
}

export async function loadOverview(db: Db, visible: Access['visible']): Promise<Overview> {
  const now = new Date();
  const day = schoolDay(now);
  const totals = await countMeals(db, visible, day.date);
  const meals = mealOptions.map(
    ({ value: meal }) =>
      totals.find((row) => row.meal === meal) ?? { meal, pending: 0, confirmed: 0 },
  );
  return { ...day, currentMeal: defaultMeal(now, day.timeZone), meals };
}

export async function loadToday(
  db: Db,
  visible: Access['visible'],
  requested?: TakeoutMeal,
): Promise<Today> {
  const now = new Date();
  const day = schoolDay(now);
  const meal = requested ?? defaultMeal(now, day.timeZone);
  validateMeal(meal);
  const rows = await pickupRows(db, visible, day.date, meal);
  const result: Today = { ...day, meal, pending: [], confirmed: [] };
  for (const row of rows) {
    const student = {
      studentId: row.studentId,
      studentName: displayName(row),
      homeroomClassName: row.homeroomClassName,
      meal,
    };
    if (row.pickupId) {
      result.confirmed.push({
        ...student,
        pickupId: row.pickupId,
        status: 'CONFIRMED',
        confirmedAt: row.confirmedAt?.toISOString() ?? null,
        confirmedByName: row.confirmedByName,
      });
    } else {
      result.pending.push({
        ...student,
        status: 'PENDING',
        confirmedAt: null,
        confirmedByName: null,
      });
    }
  }
  return result;
}
