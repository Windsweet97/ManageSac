'use client';
import { useTranslation } from '@/lib/language';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IconX } from '@tabler/icons-react';
import clsx from 'clsx';

interface DialogProps {
  title: string;
  placement?: 'center' | 'right' | 'left';
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({
  title,
  placement = 'center',
  busy = false,
  onClose,
  children,
}: DialogProps) {
  const t = useTranslation();

  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  // 独立挂载，避免父级列表间距覆盖原生对话框的定位。
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
      className={clsx(
        'bg-white p-0 text-ink shadow-dialog',
        placement === 'center'
          ? 'enter m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl'
          : 'slide-in fixed inset-y-0 m-0 h-dvh max-h-dvh w-full max-w-none overflow-hidden',
        placement === 'right' && 'left-auto right-0 ml-auto sm:max-w-[520px]',
        placement === 'left' &&
          'left-0 right-auto mr-auto max-w-[min(288px,90vw)] [--slide-from:-100%]',
      )}
    >
      <div className={clsx('flex min-w-0 flex-col', placement !== 'center' && 'h-full')}>
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-line py-3 pl-6 pr-4">
          <h2 id={titleId} className="text-lg">
            {t(title)}
          </h2>
          <button
            type="button"
            aria-label={t('关闭')}
            className="icon-button"
            disabled={busy}
            onClick={onClose}
          >
            <IconX size={20} aria-hidden />
          </button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

export function DialogFooter({ children }: { children: ReactNode }) {
  return (
    <footer className="flex shrink-0 justify-end gap-2 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
      {children}
    </footer>
  );
}
