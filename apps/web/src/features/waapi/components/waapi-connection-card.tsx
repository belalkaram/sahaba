'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { MessageSquare } from 'lucide-react';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { buttonClasses } from '../../../components/ui/button';
import { waapiApi, type WaapiSettingsStatus } from '../api';

export function WaapiConnectionCard() {
  const [status, setStatus] = useState<WaapiSettingsStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void waapiApi
      .settings()
      .then(setStatus)
      .catch(() => setError('تعذر تحميل حالة ربط WAAPI.'));
  }, []);

  const badge = !status
    ? null
    : status.enabled
      ? <Badge variant="success" size="sm">مفعّل</Badge>
      : status.configured
        ? <Badge variant="warning" size="sm">مربوط (متوقف)</Badge>
        : <Badge variant="neutral" size="sm">غير مربوط</Badge>;

  return (
    <Card className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <span className="grid h-10 w-10 place-items-center rounded-md bg-surface-muted text-fg-muted">
          <MessageSquare size={20} strokeWidth={1.75} aria-hidden />
        </span>
        {badge}
      </div>
      <h2 className="ltr-isolate text-base font-bold text-fg">بوابة واتساب (WAAPI)</h2>
      <p className="text-sm leading-relaxed text-fg-muted">
        إرسال رسائل واتساب والتنبيهات وإدارة الأجهزة ورمز QR والتطبيقات والـ Webhooks عبر منصة WAAPI.
      </p>
      {error ? (
        <p className="text-xs text-danger">{error}</p>
      ) : (
        <div className="space-y-3 border-t border-border-subtle pt-3 text-xs text-fg-muted">
          {status?.auth_key_masked && (
            <p>
              Auth Key: <span className="ltr-isolate font-mono text-fg">{status.auth_key_masked}</span>
            </p>
          )}
          <div>
            <Link href="/admin/waapi" className={buttonClasses('primary', 'sm')}>
              إدارة ربط WAAPI
            </Link>
          </div>
        </div>
      )}
    </Card>
  );
}
