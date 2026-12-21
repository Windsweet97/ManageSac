import { useTranslation } from '@/lib/language';
import { type SelectHTMLAttributes, forwardRef, useId } from 'react';
import { IconChevronDown } from '@tabler/icons-react';
import clsx from 'clsx';

export interface SelectOption {
  value: string;
  label: string;
}
export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: readonly SelectOption[];
  placeholder?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { label, error, options, placeholder, className, id, ...props },
  ref,
) {
  const t = useTranslation();

  const generatedId = useId();
  const selectId = id ?? generatedId;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {label && (
        <label htmlFor={selectId} className="text-sm font-medium">
          {t(label)}
        </label>
      )}
      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          className={clsx('field cursor-pointer appearance-none truncate pr-10', className)}
          aria-invalid={!!error}
          aria-describedby={error ? selectId + '-error' : undefined}
          {...props}
        >
          {placeholder && <option value="">{t(placeholder)}</option>}
          {options.map(({ label, value }) => (
            <option key={value} value={value}>
              {t(label)}
            </option>
          ))}
        </select>
        <IconChevronDown
          size={16}
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
          aria-hidden
        />
      </div>
      {error && (
        <p id={selectId + '-error'} role="alert" className="text-sm text-danger">
          {t(error)}
        </p>
      )}
    </div>
  );
});
