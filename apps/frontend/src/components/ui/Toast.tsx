'use client';
import { useTranslation } from '@/lib/language';

import { useCallback, useEffect, useState } from 'react';
import { IconX, IconCircleCheck, IconInfoCircle } from '@tabler/icons-react';
import clsx from 'clsx';

type ToastVariant = 'success' | 'error' | 'warning' | 'info';
interface Toast {
  id: number;
  message: string;
  variant: ToastVariant;
}
const listeners = new Set<(toast: Toast) => void>();
let nextId = 0;

export function showToast(message: string, variant: ToastVariant = 'info') {
  const toast = { id: ++nextId, message, variant };
  listeners.forEach((notify) => notify(toast));
}

const colors = {
  success: 'text-success',
  error: 'text-danger',
  warning: 'text-warning',
  info: 'text-primary',
};

export function ToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  useEffect(() => {
    const add = (toast: Toast) => setToasts((items) => [...items.slice(-2), toast]);
    listeners.add(add);
    return () => {
      listeners.delete(add);
    };
  }, []);
  const remove = useCallback(
    (id: number) => setToasts((items) => items.filter((item) => item.id !== id)),
    [],
  );
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-4 z-toast flex flex-col items-center gap-2"
    >
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDone={remove} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onDone }: { toast: Toast; onDone: (id: number) => void }) {
  const t = useTranslation();

  useEffect(() => {
    const timer = window.setTimeout(() => onDone(toast.id), 3500);
    return () => window.clearTimeout(timer);
  }, [onDone, toast.id]);
  const Icon = toast.variant === 'success' ? IconCircleCheck : IconInfoCircle;
  return (
    <div
      className={clsx(
        'enter pointer-events-auto flex max-w-full items-center gap-2 rounded-xl bg-white pl-4 pr-1 text-sm shadow-dialog',
        colors[toast.variant],
      )}
    >
      <Icon size={20} aria-hidden />
      {t(toast.message)}
      <button
        className="icon-button"
        type="button"
        aria-label={t('关闭提示')}
        onClick={() => onDone(toast.id)}
      >
        <IconX size={16} aria-hidden />
      </button>
    </div>
  );
}
