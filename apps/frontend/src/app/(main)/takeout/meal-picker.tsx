import { useTranslation } from '@/lib/language';
import { IconMoonStars, IconSunHigh, IconSunrise } from '@tabler/icons-react';
import clsx from 'clsx';
import { mealOptions, type Meal } from 'shared';

export const mealIcons = { BREAKFAST: IconSunrise, LUNCH: IconSunHigh, DINNER: IconMoonStars };
export const mealLabel = (meal: Meal) => mealOptions.find((item) => item.value === meal)?.label;

export function MealPicker({
  value,
  onChange,
  disabled,
}: {
  value?: Meal;
  onChange: (meal: Meal) => void;
  disabled?: boolean;
}) {
  const t = useTranslation();

  return (
    <div
      role="group"
      aria-label={t('餐次')}
      className="grid w-full grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1 sm:w-auto"
    >
      {mealOptions.map(({ value: meal, label }) => {
        const Icon = mealIcons[meal];
        return (
          <button
            key={meal}
            type="button"
            aria-pressed={value === meal}
            disabled={disabled}
            onClick={() => onChange(meal)}
            className={clsx(
              'flex min-h-11 items-center justify-center gap-2 rounded-lg px-2 text-sm font-medium disabled:opacity-50 sm:min-w-24 sm:px-4',
              value === meal ? 'bg-white text-primary shadow-sm' : 'text-muted hover:text-ink',
            )}
          >
            <Icon size={18} aria-hidden />
            {t(label)}
          </button>
        );
      })}
    </div>
  );
}
