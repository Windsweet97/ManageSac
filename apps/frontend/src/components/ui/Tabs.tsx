import { useTranslation } from '@/lib/language';
import clsx from 'clsx';
import { type KeyboardEvent, type ReactNode } from 'react';

interface TabsProps<Value extends string> {
  label: string;
  panel: string;
  options: readonly { value: Value; label: string; count?: number | string }[];
  value: Value;
  onChange: (value: Value) => void;
  children: ReactNode;
  busy?: boolean;
}

// 方向键与首尾键切换焦点和面板，Tab 只停在当前标签。
export function Tabs<Value extends string>({
  label,
  panel,
  options,
  value,
  onChange,
  children,
  busy,
}: TabsProps<Value>) {
  const t = useTranslation();

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = options.length - 1;
    const next = {
      ArrowLeft: index === 0 ? last : index - 1,
      ArrowRight: index === last ? 0 : index + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = options[next].value;
    document.getElementById(panel + '-' + target)?.focus();
    onChange(target);
  }
  return (
    <>
      <div className="flex gap-6 border-b border-line" role="tablist" aria-label={t(label)}>
        {options.map((item, index) => (
          <button
            type="button"
            role="tab"
            key={item.value}
            id={panel + '-' + item.value}
            aria-controls={panel}
            aria-selected={value === item.value}
            tabIndex={value === item.value ? 0 : -1}
            aria-label={t(
              item.count === undefined ? item.label : item.label + '（' + item.count + '）',
            )}
            onKeyDown={(event) => navigate(event, index)}
            onClick={() => onChange(item.value)}
            className={clsx(
              'flex min-h-12 items-center gap-2 border-b-2 px-1 text-sm font-medium',
              value === item.value
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-ink',
            )}
          >
            {t(item.label)}
            {item.count !== undefined && (
              <span
                className={clsx(
                  'rounded-md px-2 py-0.5 text-xs',
                  value === item.value ? 'bg-primary-light text-primary-dark' : 'bg-neutral-100',
                )}
              >
                {item.count}
              </span>
            )}
          </button>
        ))}
      </div>
      <section id={panel} role="tabpanel" aria-labelledby={panel + '-' + value} aria-busy={busy}>
        {children}
      </section>
    </>
  );
}
