'use client';

import React, { useId, useMemo, useState } from 'react';
import { DayPicker } from '@daypicker/react';
import { arSA } from '@daypicker/react/locale';
import '@daypicker/react/style.css';
import {
  FloatingFocusManager,
  FloatingPortal,
  autoUpdate,
  flip,
  offset,
  shift,
  size,
  useClick,
  useDismiss,
  useFloating,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import { CalendarDays, X } from 'lucide-react';
import { cn } from '../../lib/cn';
import { formatDate, formatHijri, formatTime } from '../../lib/format';
import { FieldLabel, FieldMessage } from './field';
import { Select } from './select';

/**
 * The app's one date (and date + time) picker (UI-DATE-1), built on DayPicker.
 *
 * Values keep the native input formats so APIs and screens are unchanged:
 *   - date:      'YYYY-MM-DD'
 *   - date+time: 'YYYY-MM-DDTHH:mm' (`withTime`)
 * `onChange` receives `{ target: { value, name } }`; `onValueChange` the value itself. '' means empty.
 */

export interface DatePickerChangeEvent {
  target: { value: string; name?: string };
  currentTarget: { value: string; name?: string };
}

export interface DatePickerProps {
  label?: string;
  value?: string | null;
  onChange?: (event: DatePickerChangeEvent) => void;
  onValueChange?: (value: string) => void;
  withTime?: boolean;
  /** Earliest / latest selectable day, same format as `value`. */
  min?: string;
  max?: string;
  name?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  error?: string;
  helperText?: string;
  className?: string;
  controlSize?: 'sm' | 'md';
  'aria-label'?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Parses 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm[:ss]' as local time (never UTC). */
function parseLocal(value: string | null | undefined): Date | undefined {
  if (!value) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(value);
  if (!m) return undefined;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4] ?? 0), Number(m[5] ?? 0));
  return Number.isNaN(d.getTime()) ? undefined : d;
}

function toValue(d: Date, withTime: boolean): string {
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return withTime ? `${day}T${pad(d.getHours())}:${pad(d.getMinutes())}` : day;
}

const HOURS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: hourLabel(h) }));

function hourLabel(h: number): string {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12.toLocaleString('ar-SA')} ${h < 12 ? 'ص' : 'م'}`;
}

export function DatePicker({
  label,
  value,
  onChange,
  onValueChange,
  withTime = false,
  min,
  max,
  name,
  id,
  required,
  disabled,
  placeholder,
  error,
  helperText,
  className,
  controlSize = 'md',
  'aria-label': ariaLabel,
}: DatePickerProps) {
  const autoId = useId();
  const fieldId = id || autoId;
  const msgId = `${fieldId}-msg`;
  const [open, setOpen] = useState(false);

  const selected = parseLocal(value);
  const minDate = parseLocal(min);
  const maxDate = parseLocal(max);
  const [month, setMonth] = useState<Date>(selected ?? new Date());

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: (next) => {
      if (next) setMonth(parseLocal(value) ?? new Date());
      setOpen(next);
    },
    placement: 'bottom-end',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({ padding: 8, apply: ({ availableHeight, elements }) => {
          elements.floating.style.maxHeight = `${Math.max(availableHeight, 280)}px`;
        } }),
    ],
  });
  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context, { enabled: !disabled }),
    useDismiss(context),
    useRole(context, { role: 'dialog' }),
  ]);

  const emit = (next: string) => {
    const target = { value: next, name };
    onChange?.({ target, currentTarget: target });
    onValueChange?.(next);
  };

  const pickDay = (day: Date | undefined) => {
    if (!day) return;
    const d = new Date(day);
    if (withTime) {
      const base = selected ?? defaultTime();
      d.setHours(base.getHours(), base.getMinutes(), 0, 0);
    }
    emit(toValue(d, withTime));
    if (!withTime) setOpen(false);
  };

  const setTime = (part: 'h' | 'm', v: string) => {
    const d = new Date(selected ?? defaultTime());
    if (part === 'h') d.setHours(Number(v));
    else d.setMinutes(Number(v));
    emit(toValue(d, true));
  };

  const minutes = useMemo(() => {
    const list = Array.from({ length: 12 }, (_, i) => i * 5);
    if (selected && !list.includes(selected.getMinutes())) list.push(selected.getMinutes());
    return list.sort((a, b) => a - b).map((m) => ({ value: String(m), label: pad(m).replace(/\d/g, (x) => '٠١٢٣٤٥٦٧٨٩'[Number(x)]) }));
  }, [selected]);

  const shown = selected
    ? withTime
      ? `${formatDate(selected, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })} — ${formatTime(selected)}`
      : formatDate(selected, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })
    : '';

  const visibleText = shown || placeholder || (withTime ? 'اختار اليوم والوقت' : 'اختار التاريخ');
  const year = new Date().getFullYear();
  const sm = controlSize === 'sm';

  return (
    <div className={cn('w-full space-y-1.5 text-start', className)}>
      {label && (
        <FieldLabel htmlFor={fieldId} required={required}>
          {label}
        </FieldLabel>
      )}
      <div className="relative">
        <button
          id={fieldId}
          type="button"
          ref={refs.setReference}
          disabled={disabled}
          // With a visible <label> the button is named by it. With only `aria-label`, the name must also
          // contain the visible text (axe label-content-name-mismatch), so the shown value is appended.
          aria-label={label ? undefined : ariaLabel ? `${ariaLabel}: ${visibleText}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || helperText ? msgId : undefined}
          {...getReferenceProps()}
          className={cn(
            'flex w-full items-center gap-2.5 rounded-sm border bg-[var(--glass-bg-flat)] text-start shadow-[inset_0_1px_2px_var(--border-subtle)] outline-none transition-[border-color,box-shadow,background-color] duration-150',
            sm ? 'h-9 ps-3 pe-2 text-xs' : 'h-[var(--input-h)] ps-4 pe-3 text-sm',
            error ? 'border-danger bg-danger-subtle' : 'border-[var(--glass-border)] hover:border-border-strong',
            open && !error && 'border-primary bg-surface-raised shadow-[var(--focus-ring)]',
            'focus-visible:border-primary focus-visible:shadow-[var(--focus-ring)]',
            disabled && 'cursor-not-allowed bg-surface-muted opacity-60',
          )}
        >
          <CalendarDays size={sm ? 14 : 16} className={cn('shrink-0', selected ? 'text-primary' : 'text-fg-subtle')} aria-hidden />
          <span className={cn('min-w-0 flex-1 truncate', selected ? 'font-medium text-fg' : 'text-fg-subtle')}>
            {visibleText}
          </span>
        </button>
        {selected && !required && !disabled && (
          <button
            type="button"
            onClick={() => emit('')}
            aria-label="مسح التاريخ"
            className="absolute end-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-fg-subtle hover:bg-surface-muted hover:text-fg"
          >
            <X size={13} aria-hidden />
          </button>
        )}
        {/* Takes part in native form submission and `required` validation. */}
        <input
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-0"
          name={name}
          required={required}
          value={value ?? ''}
          onChange={() => undefined}
          onFocus={() => (refs.domReference.current as HTMLElement | null)?.focus()}
        />
      </div>

      {open && (
        <FloatingPortal>
          <FloatingFocusManager context={context} modal={false} initialFocus={-1}>
            <div
              ref={refs.setFloating}
              style={floatingStyles}
              {...getFloatingProps()}
              className="date-picker-pop z-[90] overflow-auto rounded-lg border border-border bg-surface-raised p-3 shadow-xl"
            >
              <DayPicker
                mode="single"
                dir="rtl"
                locale={arSA}
                numerals="arab"
                captionLayout="dropdown"
                navLayout="around"
                showOutsideDays
                month={month}
                onMonthChange={setMonth}
                selected={selected}
                onSelect={pickDay}
                required={false}
                startMonth={minDate ?? new Date(year - 90, 0)}
                endMonth={maxDate ?? new Date(year + 10, 11)}
                disabled={[...(minDate ? [{ before: minDate }] : []), ...(maxDate ? [{ after: maxDate }] : [])]}
              />

              {withTime && (
                <div className="mt-2 flex items-end gap-2 border-t border-border-subtle pt-3">
                  <Select
                    label="الساعة"
                    controlSize="sm"
                    options={HOURS}
                    value={selected ? String(selected.getHours()) : ''}
                    onValueChange={(v) => setTime('h', v)}
                    placeholder="--"
                  />
                  <Select
                    label="الدقيقة"
                    controlSize="sm"
                    options={minutes}
                    value={selected ? String(selected.getMinutes()) : ''}
                    onValueChange={(v) => setTime('m', v)}
                    placeholder="--"
                  />
                </div>
              )}

              {selected && <p className="mt-2 text-center text-xs text-fg-muted">يوافق {formatHijri(selected)}</p>}

              <div className="mt-3 flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
                <button
                  type="button"
                  onClick={() => {
                    const now = new Date();
                    if (withTime && selected) now.setHours(selected.getHours(), selected.getMinutes());
                    setMonth(now);
                    pickDay(now);
                  }}
                  className="rounded-sm px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary-subtle"
                >
                  اليوم
                </button>
                <div className="flex items-center gap-1">
                  {!required && selected && (
                    <button type="button" onClick={() => emit('')} className="rounded-sm px-3 py-1.5 text-xs font-medium text-fg-muted hover:bg-surface-muted">
                      مسح
                    </button>
                  )}
                  <button type="button" onClick={() => setOpen(false)} className="rounded-sm bg-primary px-3 py-1.5 text-xs font-semibold text-primary-fg hover:bg-primary-hover">
                    تم
                  </button>
                </div>
              </div>
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
      <FieldMessage id={msgId} error={error} helperText={helperText} />
    </div>
  );
}

/** New date+time values start at the next full hour. */
function defaultTime(): Date {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return d;
}
