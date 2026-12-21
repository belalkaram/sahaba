'use client';

import React, { useEffect, useState } from 'react';
import { adminApi, type NotificationSettings } from '../../lib/admin-api';
import { partial } from '../../lib/partial-failure';
import { useTenantKind } from '../../hooks/useTenantKind';
import { NotificationEmailCard } from './notification-email-card';

/** The academy's main email, on the settings page. */
export function TenantNotificationEmail() {
  const kind = useTenantKind();
  const [settings, setSettings] = useState<NotificationSettings | null>(null);

  useEffect(() => {
    adminApi.getNotificationSettings().then(setSettings).catch(partial(undefined));
  }, []);

  if (!settings) return null;

  return (
    <NotificationEmailCard
      title="الإيميل الأساسي"
      description={kind.t('كل ما سجّل طالب جديد وصلك إيميل هنا، ويطلع لك تنبيه عريض داخل المنصة.')}
      value={settings.notification_email}
      hint={
        settings.notification_email
          ? 'عليه توصل تنبيهات التسجيل.'
          : settings.recipients.length > 0
            ? `ما حددت إيميل للحين، فالتنبيهات توصل على ${settings.recipients.join('، ')}`
            : 'ما فيه إيميل يستقبل التنبيهات. اكتب واحد.'
      }
      onSave={async (email) => setSettings(await adminApi.updateNotificationSettings(email))}
    />
  );
}
