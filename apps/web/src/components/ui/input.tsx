'use client';

import React, { forwardRef, useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../lib/cn';
import { normalizeDigits } from '../../lib/format';
import { controlBase, controlError, controlNormal, FieldLabel, FieldMessage } from './field';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  /** Icon at the inline start (right in RTL). */
  iconPrefix?: React.ReactNode;
  /** Icon or action at the inline end (left in RTL). */
  iconSuffix?: React.ReactNode;
  inputSize?: 'md' | 'lg';
}

const NUMERIC_TYPES = new Set(['number', 'tel']);
const NUMERIC_MODES = new Set(['numeric', 'decimal', 'tel']);

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    { label, error, helperText, iconPrefix, iconSuffix, inputSize = 'md', className = '', id, onChange, type, inputMode, ...props },
    ref,
  ) => {
    const autoId = useId();
    const [revealed, setRevealed] = useState(false);
    const isPassword = type === 'password';
    // Every password field gets the show/hide button, unless the caller supplies its own suffix.
    const suffix =
      iconSuffix ??
      (isPassword ? (
        <button
          type="button"
          onClick={() => setRevealed((v) => !v)}
          className="grid h-8 w-8 place-items-center rounded-sm text-fg-subtle transition-colors hover:text-fg"
          aria-label={revealed ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'}
          aria-pressed={revealed}
        >
          {revealed ? <EyeOff size={18} strokeWidth={1.75} aria-hidden /> : <Eye size={18} strokeWidth={1.75} aria-hidden />}
        </button>
      ) : null);
    const inputId = id || autoId;
    const msgId = `${inputId}-msg`;
    const numeric = NUMERIC_TYPES.has(type ?? '') || NUMERIC_MODES.has(inputMode ?? '');

    // OD-17: accept Arabic-Indic digits; the app and API always receive 0-9.
    const handleChange: React.ChangeEventHandler<HTMLInputElement> = (e) => {
      if (numeric) {
        const normalized = normalizeDigits(e.target.value);
        if (normalized !== e.target.value) e.target.value = normalized;
      }
      onChange?.(e);
    };

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <FieldLabel htmlFor={inputId} required={props.required}>
            {label}
          </FieldLabel>
        )}
        {/* Same direction as the input, so icons and their padding stay on the same side. */}
        <div className="relative flex items-center" dir={props.dir} suppressHydrationWarning>
          {iconPrefix && (
            <span className="pointer-events-none absolute start-[14px] flex items-center text-fg-subtle">{iconPrefix}</span>
          )}
          <input
            id={inputId}
            ref={ref}
            type={isPassword && revealed ? 'text' : type}
            inputMode={inputMode}
            aria-invalid={error ? true : undefined}
            aria-describedby={error || helperText ? msgId : undefined}
            onChange={handleChange}
            suppressHydrationWarning
            className={cn(
              controlBase,
              error ? controlError : controlNormal,
              inputSize === 'lg' ? 'h-[var(--control-h-lg)] px-4' : 'h-[var(--input-h)] px-4',
              iconPrefix && 'ps-11',
              suffix && 'pe-11',
              className,
            )}
            {...props}
          />
          {suffix && <span className="absolute end-1.5 flex items-center text-fg-subtle">{suffix}</span>}
        </div>
        <FieldMessage id={msgId} error={error} helperText={helperText} />
      </div>
    );
  },
);
Input.displayName = 'Input';
