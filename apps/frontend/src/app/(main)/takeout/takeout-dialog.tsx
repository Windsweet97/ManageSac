'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { IconX } from '@tabler/icons-react';

export function TakeoutDialog({
  title,
  drawer = false,
  busy = false,
  onClose,
  children,
}: {
  title: string;
  drawer?: boolean;
  busy?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className={
        drawer
          ? 'fixed inset-0 m-0 h-[100dvh] max-h-[100dvh] w-full max-w-none overflow-hidden bg-white p-0 text-gray-900 shadow-xl backdrop:bg-black/40 md:inset-y-0 md:left-auto md:right-0 md:ml-auto md:w-[520px]'
          : 'm-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl bg-white p-0 text-gray-900 shadow-xl backdrop:bg-black/40'
      }
    >
      <div className={drawer ? 'flex h-full flex-col' : ''}>
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="关闭"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-gray-500 hover:bg-gray-100 disabled:opacity-50"
          >
            <IconX size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
