'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { formatAlertError } from '../../lib/error-message';

export type ToastType = 'success' | 'danger' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
  duration?: number;
}

/**
 * What `useToast()` returns: actions only. The list of visible toasts is not part of the shared
 * value, so showing or dismissing a toast does not re-render every component that calls
 * `useToast()` (PERF-06) — only the viewport below re-renders.
 */
interface ToastContextType {
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  removeToast: (id: string) => void;
  success: (title: string, description?: string) => void;
  danger: (title: string, description?: string) => void;
  warning: (title: string, description?: string) => void;
  info: (title: string, description?: string) => void;
  fromError: (err: unknown, fallbackTitle?: string) => void;
}

const DEFAULT_DURATIONS: Record<ToastType, number> = {
  success: 4000,
  info: 4000,
  warning: 5000,
  danger: 6000,
};

const MAX_TOASTS = 5;

const TONE_STYLES: Record<
  ToastType,
  { border: string; iconBox: string; icon: React.ElementType; role: 'alert' | 'status' }
> = {
  success: {
    border: 'border-success/30 border-s-4 border-s-success',
    iconBox: 'bg-success-subtle text-success',
    icon: CircleCheck,
    role: 'status',
  },
  danger: {
    border: 'border-danger/30 border-s-4 border-s-danger',
    iconBox: 'bg-danger-subtle text-danger',
    icon: CircleAlert,
    role: 'alert',
  },
  warning: {
    border: 'border-warning/30 border-s-4 border-s-warning',
    iconBox: 'bg-warning-subtle text-warning',
    icon: TriangleAlert,
    role: 'alert',
  },
  info: {
    border: 'border-info/30 border-s-4 border-s-info',
    iconBox: 'bg-info-subtle text-info',
    icon: Info,
    role: 'status',
  },
};

const ToastContext = createContext<ToastContextType | undefined>(undefined);

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: (id: string) => void }) {
  const tone = TONE_STYLES[toast.type];
  const Icon = tone.icon;
  const duration = toast.duration ?? DEFAULT_DURATIONS[toast.type];
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(duration);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (duration <= 0 || paused) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, Math.max(remainingRef.current, 0));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(remainingRef.current - elapsed, 0);
    };
  }, [duration, paused, onDismiss, toast.id]);

  return (
    <div
      role={tone.role}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`glass pointer-events-auto flex items-start gap-3 rounded-lg border p-4 text-fg shadow-lg transition-all animate-in slide-in-from-bottom-2 duration-200 ${tone.border}`}
    >
      <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md ${tone.iconBox}`}>
        <Icon size={18} strokeWidth={1.75} aria-hidden />
      </div>
      <div className="min-w-0 flex-1 pt-0.5">
        <h5 className="text-sm font-bold leading-snug text-fg">{toast.title}</h5>
        {toast.description && (
          <p className="mt-1 whitespace-pre-line break-words text-xs leading-relaxed text-fg-muted">
            {toast.description}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="-me-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-fg-subtle transition-colors hover:bg-surface-muted hover:text-fg"
        aria-label="إغلاق التنبيه"
      >
        <X size={16} strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ type, title, description, duration }: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => {
        const next = [...prev, { id, type, title, description, duration: duration ?? DEFAULT_DURATIONS[type] }];
        return next.length > MAX_TOASTS ? next.slice(next.length - MAX_TOASTS) : next;
      });
    },
    []
  );

  const success = useCallback(
    (title: string, description?: string) => addToast({ type: 'success', title, description }),
    [addToast]
  );
  const danger = useCallback(
    (title: string, description?: string) => addToast({ type: 'danger', title, description }),
    [addToast]
  );
  const warning = useCallback(
    (title: string, description?: string) => addToast({ type: 'warning', title, description }),
    [addToast]
  );
  const info = useCallback(
    (title: string, description?: string) => addToast({ type: 'info', title, description }),
    [addToast]
  );
  const fromError = useCallback(
    (err: unknown, fallbackTitle?: string) => {
      const { title, description } = formatAlertError(err, fallbackTitle);
      addToast({ type: 'danger', title, description });
    },
    [addToast]
  );

  const actions = useMemo<ToastContextType>(
    () => ({ addToast, removeToast, success, danger, warning, info, fromError }),
    [addToast, removeToast, success, danger, warning, info, fromError],
  );

  return (
    <ToastContext.Provider value={actions}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-4 bottom-20 z-[90] flex flex-col gap-2.5 md:inset-x-auto md:bottom-5 md:end-5 md:w-full md:max-w-md"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={removeToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextType {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}
