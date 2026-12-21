import { useTranslation } from '@/lib/language';
import { IconSearch, IconX } from '@tabler/icons-react';
import { useId, useRef, useState } from 'react';

export function Search({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
}) {
  const t = useTranslation();

  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  // 输入法选字期间只更新输入框，避免用未完成的拼音筛选名单。
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? value;
  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className="sr-only">
        {t(label)}
      </label>
      <IconSearch
        size={18}
        aria-hidden
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
      />
      <input
        type="search"
        ref={input}
        id={id}
        maxLength={120}
        value={text}
        placeholder={t(label)}
        onCompositionStart={(e) => setDraft(e.currentTarget.value)}
        onCompositionEnd={(e) => {
          setDraft(null);
          if (e.currentTarget.value !== value) onChange(e.currentTarget.value);
        }}
        onChange={(e) => {
          if (draft !== null) setDraft(e.target.value);
          else if (e.target.value !== value) onChange(e.target.value);
        }}
        className="field pl-10 pr-11 [&::-webkit-search-cancel-button]:appearance-none"
      />
      {text && (
        <button
          type="button"
          aria-label={t('清空输入')}
          className="icon-button absolute right-0 top-0"
          onClick={() => {
            setDraft(null);
            onChange('');
            input.current?.focus();
          }}
        >
          <IconX size={16} aria-hidden />
        </button>
      )}
    </div>
  );
}
