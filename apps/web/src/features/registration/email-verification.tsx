'use client';

/**
 * Email field with proof of ownership: send a 6-digit code, type it, get a token the sign-up request carries.
 * When the platform does not require the proof (GET /public/config), this is a plain email field.
 */

import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ApiError } from '../../lib/api-client';
import { publicApi } from '../../lib/public-api';
import { emailProblem } from '../../lib/validation';
import { normalizeDigits } from '../../lib/format';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';

/** True until the server says otherwise; the server enforces it either way. */
export function useEmailVerificationRequired(): boolean {
  const [required, setRequired] = useState(true);
  useEffect(() => {
    publicApi
      .getConfig()
      .then((cfg) => setRequired(cfg.email_verification_required !== false))
      .catch(() => setRequired(true));
  }, []);
  return required;
}

interface Props {
  label: string;
  email: string;
  /** Empty until the address is proven. */
  token: string;
  required: boolean;
  error?: string;
  placeholder?: string;
  helperText?: string;
  onEmailChange: (email: string) => void;
  onToken: (token: string) => void;
}

export function VerifiedEmailField({ label, email, token, required, error, placeholder, helperText, onEmailChange, onToken }: Props) {
  const [sentTo, setSentTo] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const address = email.trim().toLowerCase();
  const codeStep = required && !token && sentTo !== '' && sentTo === address;

  const send = async () => {
    const invalid = emailProblem(email) ?? (address ? null : 'اكتب الإيميل الأول.');
    setProblem(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const { resend_in } = await publicApi.sendEmailCode(address);
      setSentTo(address);
      setCode('');
      setWait(resend_in);
    } catch (err) {
      // A code went out less than a minute ago: let the person type it.
      if (err instanceof ApiError && err.code === 'CODE_RECENTLY_SENT') setSentTo(address);
      setProblem(err instanceof ApiError ? err.message : 'ما قدرنا نرسل الرمز. تأكد من النت وجرّب مرة ثانية.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!/^\d{6}$/.test(code)) {
      setProblem('الرمز ٦ أرقام.');
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      onToken(await publicApi.confirmEmailCode(address, code));
    } catch (err) {
      setProblem(err instanceof ApiError ? err.message : 'ما قدرنا نتحقق من الرمز. جرّب مرة ثانية.');
    } finally {
      setBusy(false);
    }
  };

  // These fields sit inside sign-up forms: Enter must run this step, not submit the whole form.
  const onEnter = (action: () => void) => (e: React.KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (!busy) action();
  };

  return (
    <div className="space-y-3">
      <Input
        label={label}
        required={required}
        type="email"
        dir="ltr"
        autoComplete="email"
        placeholder={placeholder}
        value={email}
        error={error ?? (codeStep ? undefined : problem ?? undefined)}
        helperText={helperText}
        onKeyDown={required && !token ? onEnter(send) : undefined}
        onChange={(e) => {
          onEmailChange(e.target.value);
          if (token) onToken('');
          setProblem(null);
        }}
      />

      {required && token && (
        <p role="status" className="flex items-center gap-2 text-sm font-semibold text-success">
          <CheckCircle2 size={18} aria-hidden /> تم تأكيد الإيميل
        </p>
      )}

      {required && !token && !codeStep && (
        <Button type="button" variant="secondary" onClick={send} isLoading={busy} disabled={!address}>
          أرسل رمز التأكيد
        </Button>
      )}

      {codeStep && (
        <div className="space-y-3 rounded-lg border border-border bg-surface-sunken p-4">
          <p className="text-sm text-fg-muted">
            أرسلنا رمز من ٦ أرقام على <span className="ltr-isolate font-semibold text-fg">{address}</span>. لو ما وصلك، شوف في الرسائل غير المرغوب فيها.
          </p>
          <Input
            label="رمز التأكيد"
            inputMode="numeric"
            autoComplete="one-time-code"
            dir="ltr"
            maxLength={6}
            className="text-center font-mono text-lg tracking-[0.5em]"
            value={code}
            error={problem ?? undefined}
            onKeyDown={onEnter(confirm)}
            onChange={(e) => setCode(normalizeDigits(e.target.value).replace(/\D/g, ''))}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="primary" onClick={confirm} isLoading={busy} disabled={code.length !== 6}>
              تأكيد الرمز
            </Button>
            <Button type="button" variant="ghost" onClick={send} disabled={busy || wait > 0}>
              {wait > 0 ? `إعادة الإرسال بعد ${wait} ثانية` : 'أرسل الرمز مرة ثانية'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
