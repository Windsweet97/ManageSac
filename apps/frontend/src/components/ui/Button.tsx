import { type ButtonHTMLAttributes, forwardRef } from 'react';
import { IconLoader2 } from '@tabler/icons-react';
import clsx from 'clsx';

const variants = {
  primary: 'bg-primary text-white enabled:hover:bg-primary-dark',
  secondary: 'bg-white text-ink ring-1 ring-inset ring-black/10 enabled:hover:bg-neutral-50',
  danger: 'bg-danger text-white enabled:hover:bg-red-900',
  ghost: 'text-muted enabled:hover:bg-neutral-100 enabled:hover:text-ink',
  link: 'text-primary enabled:hover:bg-primary-light',
  destructive: 'text-danger enabled:hover:bg-danger-light',
};

const sizes = {
  sm: 'min-h-11 px-2 text-sm md:min-h-9',
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-12 px-6 text-base',
};

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    type = 'button',
    loading,
    disabled,
    className,
    children,
    ...props
  },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading}
      className={clsx(
        'inline-flex shrink-0 items-center justify-center gap-2 rounded-lg font-medium disabled:opacity-50',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    >
      {loading && <IconLoader2 aria-hidden size={18} className="animate-spin" />}
      {children}
    </button>
  );
});
