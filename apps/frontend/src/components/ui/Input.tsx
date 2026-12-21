import { useTranslation } from '@/lib/language';
import { type InputHTMLAttributes, forwardRef, useId } from 'react';
import clsx from 'clsx';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, helperText, className, id, ...props },
  ref,
) {
  const t = useTranslation();

  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hint = error || helperText;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium">
          {t(label)}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        className={clsx('field', className)}
        aria-invalid={!!error}
        aria-describedby={hint ? inputId + '-hint' : undefined}
        {...props}
      />
      {hint && (
        <p
          id={inputId + '-hint'}
          className={clsx('text-sm', error ? 'text-danger' : 'text-muted')}
          role={error ? 'alert' : undefined}
        >
          {t(hint)}
        </p>
      )}
    </div>
  );
});
