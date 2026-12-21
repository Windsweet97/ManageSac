'use client';

import { useEffect, useState, useCallback } from 'react';
import clsx from 'clsx';

type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface Toast {
  id: string;
  message: string;
  variant: ToastVariant;
}

let toastListeners: Array<(toast: Toast) => void> = [];

export function showToast(message: string, variant: ToastVariant = 'info') {
  const toast: Toast = { id: Math.random().toString(36).slice(2), message, variant };
  toastListeners.forEach((fn) => fn(toast));
}

const variantStyles: Record<ToastVariant, string> = {
  success: 'bg-success text-white',
  error: 'bg-danger text-white',
  warning: 'bg-warning text-white',
  info: 'bg-info text-white',
};

export function ToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const addToast = useCallback((toast: Toast) => {
    setToasts((prev) => [...prev, toast]);
  }, []);

  useEffect(() => {
    toastListeners.push(addToast);
    return () => {
      toastListeners = toastListeners.filter((fn) => fn !== addToast);
    };
  }, [addToast]);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2" aria-live="polite">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDone={() => removeToast(toast.id)} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onDone }: { toast: Toast; onDone: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDone, 3000);
    return () => clearTimeout(timer);
  }, [onDone]);

  return (
    <div
      className={clsx(
        'flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-sm font-medium min-w-[280px] max-w-[400px] animate-in slide-in-from-right',
        variantStyles[toast.variant],
      )}
      role="alert"
    >
      <span className="flex-1">{toast.message}</span>
      <button
        onClick={onDone}
        className="opacity-70 hover:opacity-100 text-white"
        aria-label="关闭"
      >
        ✕
      </button>
    </div>
  );
}
