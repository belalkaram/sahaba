'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  MessageSquare,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Webhook,
} from 'lucide-react';
import { PageHeader } from '../../../components/ui/page-header';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog';
import { ApiError } from '../../../lib/api-client';
import { formatDate } from '../../../lib/format';
import {
  waapiApi,
  type WaapiLogEntry,
  type WaapiSettingsStatus,
} from '../../../features/waapi/api';

type TabKey = 'settings' | 'devices' | 'apps' | 'send' | 'webhooks';

interface Notice {
  tone: 'success' | 'danger';
  text: string;
}

function extractList(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as Record<string, unknown>[];
    if (Array.isArray(obj.devices)) return obj.devices as Record<string, unknown>[];
    if (Array.isArray(obj.apps)) return obj.apps as Record<string, unknown>[];
    if (Array.isArray(obj.groups)) return obj.groups as Record<string, unknown>[];
  }
  return [];
}

function extractQrValue(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const data = (obj.data && typeof obj.data === 'object' ? obj.data : obj) as Record<string, unknown>;
  const candidate = data.qr ?? data.qr_code ?? data.qrcode ?? data.base64 ?? obj.qr;
  return typeof candidate === 'string' && candidate.length > 0 ? candidate : null;
}

export default function AdminWaapiPage() {
  const [tab, setTab] = useState<TabKey>('settings');
  const [status, setStatus] = useState<WaapiSettingsStatus | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  // Settings form
  const [authKey, setAuthKey] = useState('');
  const [appKey, setAppKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://waapi.octopusteam.net/api');
  const [defaultDeviceId, setDefaultDeviceId] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  // Devices
  const [devices, setDevices] = useState<Record<string, unknown>[]>([]);
  const [newDeviceName, setNewDeviceName] = useState('');
  const [qrPreview, setQrPreview] = useState<{ deviceId: string; qr: string | null; raw: unknown } | null>(null);
  const [deviceStatusPreview, setDeviceStatusPreview] = useState<{ deviceId: string; raw: unknown } | null>(null);

  // Apps
  const [apps, setApps] = useState<Record<string, unknown>[]>([]);
  const [newAppName, setNewAppName] = useState('');
  const [newAppDeviceId, setNewAppDeviceId] = useState('');

  // Send & Groups
  const [sendMode, setSendMode] = useState<'auto' | 'app' | 'conversation' | 'group'>('auto');
  const [sendType, setSendType] = useState<'text' | 'media' | 'template'>('text');
  const [sendTo, setSendTo] = useState('');
  const [sendDeviceId, setSendDeviceId] = useState('');
  const [sendGroupId, setSendGroupId] = useState('');
  const [sendMessageText, setSendMessageText] = useState('');
  const [sendFileUrl, setSendFileUrl] = useState('');
  const [sendTemplateId, setSendTemplateId] = useState('');
  const [sendResult, setSendResult] = useState<unknown>(null);
  const [groups, setGroups] = useState<Record<string, unknown>[]>([]);
  const [presencePhone, setPresencePhone] = useState('');
  const [presenceResult, setPresenceResult] = useState<unknown>(null);

  // Webhooks & Logs
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookRaw, setWebhookRaw] = useState<unknown>(null);
  const [logs, setLogs] = useState<WaapiLogEntry[]>([]);
  const [statusMessageId, setStatusMessageId] = useState('');
  const [statusCheckResult, setStatusCheckResult] = useState<unknown>(null);

  const showError = (err: unknown, fallback: string) => {
    const msg = err instanceof ApiError ? err.message : fallback;
    setNotice({ tone: 'danger', text: msg });
  };

  const loadSettings = useCallback(async () => {
    try {
      const s = await waapiApi.settings();
      setStatus(s);
      setBaseUrl(s.base_url || 'https://waapi.octopusteam.net/api');
      setDefaultDeviceId(s.default_device_id ?? '');
      setEnabled(s.enabled);
      if (s.default_device_id) {
        setSendDeviceId((prev) => prev || s.default_device_id || '');
        setNewAppDeviceId((prev) => prev || s.default_device_id || '');
      }
    } catch (err) {
      showError(err, 'تعذر تحميل إعدادات WAAPI.');
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const loadDevices = async () => {
    setBusy(true);
    try {
      const res = await waapiApi.listDevices();
      setDevices(extractList(res));
    } catch (err) {
      showError(err, 'تعذر جلب الأجهزة.');
    } finally {
      setBusy(false);
    }
  };

  const loadApps = async () => {
    setBusy(true);
    try {
      const res = await waapiApi.listApps();
      setApps(extractList(res));
    } catch (err) {
      showError(err, 'تعذر جلب التطبيقات.');
    } finally {
      setBusy(false);
    }
  };

  const loadWebhooksAndLogs = async () => {
    setBusy(true);
    try {
      const [logRows, wh] = await Promise.allSettled([
        waapiApi.logs(),
        status?.configured ? waapiApi.getWebhookSettings() : Promise.resolve(null),
      ]);
      if (logRows.status === 'fulfilled') setLogs(logRows.value);
      if (wh.status === 'fulfilled' && wh.value) {
        setWebhookRaw(wh.value);
        const obj = wh.value as Record<string, unknown>;
        const data = (obj.data && typeof obj.data === 'object' ? obj.data : obj) as Record<string, unknown>;
        if (typeof data.webhook_url === 'string') setWebhookUrl(data.webhook_url);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const updated = await waapiApi.updateSettings({
        enabled,
        base_url: baseUrl.trim() || undefined,
        auth_key: authKey.trim() || undefined,
        app_key: appKey.trim() !== '' ? appKey.trim() : undefined,
        default_device_id: defaultDeviceId.trim(),
      });
      setStatus(updated);
      setAuthKey('');
      setAppKey('');
      setNotice({ tone: 'success', text: 'تم حفظ إعدادات WAAPI بنجاح.' });
    } catch (err) {
      showError(err, 'تعذر حفظ الإعدادات.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    try {
      const updated = await waapiApi.disconnect();
      setStatus(updated);
      setEnabled(false);
      setDefaultDeviceId('');
      setNotice({ tone: 'success', text: 'تم فصل ربط WAAPI وحذف المفاتيح.' });
    } catch (err) {
      showError(err, 'تعذر فصل الربط.');
    } finally {
      setBusy(false);
      setDisconnectOpen(false);
    }
  };

  const handleCreateDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceName.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await waapiApi.createDevice(newDeviceName.trim());
      setNewDeviceName('');
      setNotice({ tone: 'success', text: 'تم إنشاء الجهاز.' });
      await loadDevices();
    } catch (err) {
      showError(err, 'تعذر إنشاء الجهاز.');
    } finally {
      setBusy(false);
    }
  };

  const handleGetQr = async (uuid: string) => {
    setBusy(true);
    try {
      const raw = await waapiApi.getDeviceQr(uuid);
      setQrPreview({ deviceId: uuid, qr: extractQrValue(raw), raw });
    } catch (err) {
      showError(err, 'تعذر جلب رمز QR.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeviceStatus = async (uuid: string) => {
    setBusy(true);
    try {
      const raw = await waapiApi.getDeviceStatus(uuid);
      setDeviceStatusPreview({ deviceId: uuid, raw });
    } catch (err) {
      showError(err, 'تعذر فحص حالة الجهاز.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDevice = async (uuid: string) => {
    setBusy(true);
    try {
      await waapiApi.deleteDevice(uuid);
      setNotice({ tone: 'success', text: 'تم حذف الجهاز.' });
      await loadDevices();
    } catch (err) {
      showError(err, 'تعذر حذف الجهاز.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAppName.trim() || !newAppDeviceId.trim()) return;
    setBusy(true);
    try {
      await waapiApi.createApp(newAppDeviceId.trim(), newAppName.trim());
      setNewAppName('');
      setNotice({ tone: 'success', text: 'تم إنشاء التطبيق.' });
      await loadApps();
    } catch (err) {
      showError(err, 'تعذر إنشاء التطبيق.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteApp = async (uuid: string) => {
    setBusy(true);
    try {
      await waapiApi.deleteApp(uuid);
      setNotice({ tone: 'success', text: 'تم حذف التطبيق.' });
      await loadApps();
    } catch (err) {
      showError(err, 'تعذر حذف التطبيق.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    setSendResult(null);
    try {
      const res = await waapiApi.sendMessage({
        mode: sendMode,
        type: sendType,
        to: sendMode === 'group' ? undefined : sendTo.trim(),
        group_id: sendMode === 'group' ? sendGroupId.trim() : undefined,
        device_id: sendDeviceId.trim() || undefined,
        message: sendMessageText,
        file: sendType === 'media' && sendFileUrl.trim() ? sendFileUrl.trim() : undefined,
        template_id: sendType === 'template' && sendTemplateId.trim() ? sendTemplateId.trim() : undefined,
      });
      setSendResult(res);
      setNotice({ tone: 'success', text: 'تم إرسال الرسالة عبر WAAPI.' });
    } catch (err) {
      showError(err, 'فشل إرسال الرسالة.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadGroups = async () => {
    if (!sendDeviceId.trim()) {
      setNotice({ tone: 'danger', text: 'أدخل Device UUID أولاً لجلب المجموعات.' });
      return;
    }
    setBusy(true);
    try {
      const res = await waapiApi.listGroups(sendDeviceId.trim());
      setGroups(extractList(res));
    } catch (err) {
      showError(err, 'تعذر جلب المجموعات.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckPresence = async () => {
    if (!presencePhone.trim() || !sendDeviceId.trim()) return;
    setBusy(true);
    try {
      setPresenceResult(await waapiApi.contactPresence(presencePhone.trim(), sendDeviceId.trim()));
    } catch (err) {
      showError(err, 'تعذر فحص حالة الرقم.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!webhookUrl.trim()) return;
    setBusy(true);
    try {
      const res = await waapiApi.updateWebhookSettings(webhookUrl.trim());
      setWebhookRaw(res);
      setNotice({ tone: 'success', text: 'تم تحديث رابط Webhook بنجاح.' });
    } catch (err) {
      showError(err, 'تعذر تحديث Webhook.');
    } finally {
      setBusy(false);
    }
  };

  const handleCheckMsgStatus = async () => {
    if (!statusMessageId.trim()) return;
    setBusy(true);
    try {
      setStatusCheckResult(await waapiApi.checkMessageStatus(statusMessageId.trim()));
    } catch (err) {
      showError(err, 'تعذر جلب حالة الرسالة.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'settings', label: 'الإعدادات والمفاتيح', icon: <KeyRound size={16} /> },
    { key: 'devices', label: 'الأجهزة و QR', icon: <Smartphone size={16} /> },
    { key: 'apps', label: 'التطبيقات (Apps)', icon: <MessageSquare size={16} /> },
    { key: 'send', label: 'الإرسال والمجموعات', icon: <Send size={16} /> },
    { key: 'webhooks', label: 'Webhook والسجل', icon: <Webhook size={16} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="ربط واتساب (WAAPI)"
        description="إدارة الربط مع بوابة WAAPI لإرسال التنبيهات والرسائل وإدارة الأجهزة ورمز QR والتطبيقات."
        breadcrumbs={[
          { label: 'لوحة المؤسسة', href: '/admin' },
          { label: 'التكاملات', href: '/admin/integrations' },
          { label: 'WAAPI' },
        ]}
        actions={
          status && (
            <Badge variant={status.enabled ? 'success' : status.configured ? 'warning' : 'neutral'} size="sm">
              {status.enabled ? 'مفعّل' : status.configured ? 'مربوط (متوقف)' : 'غير مربوط'}
            </Badge>
          )
        }
      />

      {notice && (
        <div
          role="status"
          className={`rounded-md border px-4 py-3 text-sm font-medium ${
            notice.tone === 'success'
              ? 'border-success/30 bg-success/10 text-success'
              : 'border-danger/30 bg-danger/10 text-danger'
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-border-subtle pb-3">
        {tabs.map((t) => (
          <Button
            key={t.key}
            variant={tab === t.key ? 'primary' : 'secondary'}
            size="sm"
            icon={t.icon}
            onClick={() => {
              setTab(t.key);
              if (t.key === 'devices' && status?.configured) void loadDevices();
              if (t.key === 'apps' && status?.configured) void loadApps();
              if (t.key === 'webhooks') void loadWebhooksAndLogs();
            }}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {tab === 'settings' && (
        <Card className="space-y-4">
          <h2 className="text-base font-bold text-fg">بيانات الربط مع WAAPI</h2>
          <form onSubmit={handleSaveSettings} className="grid gap-4 md:grid-cols-2">
            <Input
              label="Auth Key"
              type="password"
              value={authKey}
              onChange={(e) => setAuthKey(e.target.value)}
              placeholder={status?.auth_key_masked ? `محفوظ (${status.auth_key_masked})` : 'أدخل Auth Key من لوحة WAAPI'}
              helperText="مفتاح التوثيق العام للحساب (مطلوب للتوزيع التلقائي وإدارة الأجهزة)."
            />
            <Input
              label="App Key (اختياري)"
              type="password"
              value={appKey}
              onChange={(e) => setAppKey(e.target.value)}
              placeholder={status?.app_key_masked ? `محفوظ (${status.app_key_masked})` : 'يُستخدم مع /create-message'}
              helperText="اتركه فارغاً لاستخدام التوزيع التلقائي عبر /send-message."
            />
            <Input
              label="Device UUID الافتراضي (اختياري)"
              value={defaultDeviceId}
              onChange={(e) => setDefaultDeviceId(e.target.value)}
              placeholder="مثال: 9f8c...-..."
            />
            <Input
              label="Base URL"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder="https://waapi.octopusteam.net/api"
            />
            <div className="md:col-span-2 flex items-center gap-3">
              <input
                id="waapi-enabled"
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <label htmlFor="waapi-enabled" className="text-sm font-medium text-fg">
                تفعيل الإرسال عبر WAAPI لتنبيهات المؤسسة
              </label>
            </div>
            <div className="md:col-span-2 flex flex-wrap gap-2 pt-2">
              <Button type="submit" isLoading={busy} icon={<CheckCircle2 size={16} />}>
                حفظ الإعدادات
              </Button>
              {status?.configured && (
                <Button variant="danger" onClick={() => setDisconnectOpen(true)} disabled={busy}>
                  فصل وحذف المفاتيح
                </Button>
              )}
            </div>
          </form>
        </Card>
      )}

      {tab === 'devices' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <form onSubmit={handleCreateDevice} className="flex flex-1 flex-wrap items-end gap-2">
                <div className="min-w-[220px] flex-1">
                  <Input
                    label="إضافة جهاز جديد"
                    value={newDeviceName}
                    onChange={(e) => setNewDeviceName(e.target.value)}
                    placeholder="اسم الجهاز (مثال: Main Academy Phone)"
                  />
                </div>
                <Button type="submit" isLoading={busy}>إنشاء جهاز</Button>
              </form>
              <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={loadDevices} isLoading={busy}>
                تحديث
              </Button>
            </div>
          </Card>

          {qrPreview && (
            <Card className="space-y-3 border-primary/40">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-fg">رمز QR للجهاز: {qrPreview.deviceId}</h3>
                <Button size="sm" variant="ghost" onClick={() => setQrPreview(null)}>إغلاق</Button>
              </div>
              {qrPreview.qr ? (
                qrPreview.qr.startsWith('data:image') || qrPreview.qr.startsWith('http') ? (
                  <img src={qrPreview.qr} alt="WAAPI QR Code" className="h-56 w-56 rounded border bg-white p-2" />
                ) : (
                  <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-xs">{qrPreview.qr}</pre>
                )
              ) : (
                <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-xs">
                  {JSON.stringify(qrPreview.raw, null, 2)}
                </pre>
              )}
            </Card>
          )}

          {deviceStatusPreview && (
            <Card className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-fg">حالة الجهاز: {deviceStatusPreview.deviceId}</h3>
                <Button size="sm" variant="ghost" onClick={() => setDeviceStatusPreview(null)}>إغلاق</Button>
              </div>
              <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-xs">
                {JSON.stringify(deviceStatusPreview.raw, null, 2)}
              </pre>
            </Card>
          )}

          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-fg">الأجهزة المسجلة ({devices.length})</h3>
            {devices.length === 0 ? (
              <p className="text-xs text-fg-muted">لا توجد أجهزة معروضة. تأكد من حفظ Auth Key ثم اضغط تحديث.</p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {devices.map((d, idx) => {
                  const uuid = String(d.uuid ?? d.id ?? idx);
                  const name = String(d.name ?? d.phone ?? uuid);
                  const st = String(d.status ?? 'unknown');
                  return (
                    <div key={uuid} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-semibold text-fg">{name}</p>
                        <p className="ltr-isolate font-mono text-xs text-fg-muted">{uuid} · {st}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" icon={<QrCode size={14} />} onClick={() => handleGetQr(uuid)}>
                          جلب QR
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => handleDeviceStatus(uuid)}>
                          فحص الحالة
                        </Button>
                        <Button size="sm" variant="danger" icon={<Trash2 size={14} />} onClick={() => handleDeleteDevice(uuid)}>
                          حذف
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'apps' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <form onSubmit={handleCreateApp} className="grid gap-3 md:grid-cols-3 md:items-end">
              <Input
                label="Device UUID"
                value={newAppDeviceId}
                onChange={(e) => setNewAppDeviceId(e.target.value)}
                placeholder="معرّف الجهاز المرتبط"
              />
              <Input
                label="اسم التطبيق"
                value={newAppName}
                onChange={(e) => setNewAppName(e.target.value)}
                placeholder="مثال: Sahaba LMS"
              />
              <div className="flex gap-2">
                <Button type="submit" isLoading={busy}>إنشاء تطبيق</Button>
                <Button variant="secondary" onClick={loadApps} isLoading={busy}>تحديث</Button>
              </div>
            </form>
          </Card>

          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-fg">التطبيقات ({apps.length})</h3>
            {apps.length === 0 ? (
              <p className="text-xs text-fg-muted">لا توجد تطبيقات. التوزيع التلقائي (/send-message) يعمل بدون App Key.</p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {apps.map((a, idx) => {
                  const uuid = String(a.uuid ?? a.id ?? idx);
                  const title = String(a.title ?? a.name ?? uuid);
                  const key = String(a.key ?? a.appkey ?? '');
                  return (
                    <div key={uuid} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div>
                        <p className="text-sm font-semibold text-fg">{title}</p>
                        <p className="ltr-isolate font-mono text-xs text-fg-muted">
                          UUID: {uuid} {key ? `· Key: ${key}` : ''}
                        </p>
                      </div>
                      <Button size="sm" variant="danger" icon={<Trash2 size={14} />} onClick={() => handleDeleteApp(uuid)}>
                        حذف
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === 'send' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-4">
            <h3 className="text-sm font-bold text-fg">إرسال رسالة عبر WAAPI</h3>
            <form onSubmit={handleSendMessage} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-fg-muted">طريقة الإرسال</label>
                  <select
                    value={sendMode}
                    onChange={(e) => setSendMode(e.target.value as typeof sendMode)}
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg"
                  >
                    <option value="auto">توجيه تلقائي (/send-message)</option>
                    <option value="app">تطبيق محدد (/create-message)</option>
                    <option value="conversation">صندوق المحادثات (/conversations/send-message)</option>
                    <option value="group">مجموعة (/groups/send-message)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-fg-muted">نوع الرسالة</label>
                  <select
                    value={sendType}
                    onChange={(e) => setSendType(e.target.value as typeof sendType)}
                    className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg"
                    disabled={sendMode === 'group'}
                  >
                    <option value="text">نص (text)</option>
                    <option value="media">ملف / صورة (media)</option>
                    <option value="template">قالب (template)</option>
                  </select>
                </div>
              </div>

              {sendMode === 'group' ? (
                <Input
                  label="معرف المجموعة (group_id)"
                  value={sendGroupId}
                  onChange={(e) => setSendGroupId(e.target.value)}
                  placeholder="120363XXXXXXXX@g.us"
                />
              ) : (
                <Input
                  label="رقم المستقبل (صيغة دولية بدون +)"
                  value={sendTo}
                  onChange={(e) => setSendTo(e.target.value)}
                  placeholder="2010XXXXXXXX"
                />
              )}

              {(sendMode === 'group' || sendMode === 'conversation') && (
                <Input
                  label="Device UUID"
                  value={sendDeviceId}
                  onChange={(e) => setSendDeviceId(e.target.value)}
                  placeholder="معرف الجهاز"
                />
              )}

              {sendType === 'media' && sendMode !== 'group' && (
                <Input
                  label="رابط الملف (File URL)"
                  value={sendFileUrl}
                  onChange={(e) => setSendFileUrl(e.target.value)}
                  placeholder="https://example.com/file.pdf"
                />
              )}

              {sendType === 'template' && sendMode !== 'group' && (
                <Input
                  label="معرف القالب (template_id)"
                  value={sendTemplateId}
                  onChange={(e) => setSendTemplateId(e.target.value)}
                  placeholder="template_id"
                />
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-fg-muted">نص الرسالة</label>
                <textarea
                  rows={3}
                  value={sendMessageText}
                  onChange={(e) => setSendMessageText(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg"
                  placeholder="اكتب نص الرسالة..."
                />
              </div>

              <Button type="submit" isLoading={busy} icon={<Send size={15} />}>
                إرسال الآن
              </Button>
            </form>

            {sendResult !== null && (
              <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-xs">
                {JSON.stringify(sendResult, null, 2)}
              </pre>
            )}
          </Card>

          <div className="space-y-4">
            <Card className="space-y-3">
              <h3 className="text-sm font-bold text-fg">جلب مجموعات الجهاز (/groups)</h3>
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Device UUID"
                    value={sendDeviceId}
                    onChange={(e) => setSendDeviceId(e.target.value)}
                    placeholder="أدخل Device UUID"
                  />
                </div>
                <Button variant="secondary" onClick={handleLoadGroups} isLoading={busy}>جلب المجموعات</Button>
              </div>
              {groups.length > 0 && (
                <div className="max-h-48 divide-y divide-border-subtle overflow-y-auto text-xs">
                  {groups.map((g, i) => {
                    const gid = String(g.id ?? g.group_id ?? i);
                    const gname = String(g.name ?? g.subject ?? gid);
                    return (
                      <div key={gid} className="flex items-center justify-between py-2">
                        <span className="font-medium text-fg">{gname}</span>
                        <button
                          type="button"
                          className="ltr-isolate font-mono text-primary underline"
                          onClick={() => {
                            setSendMode('group');
                            setSendGroupId(gid);
                          }}
                        >
                          {gid}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card className="space-y-3">
              <h3 className="text-sm font-bold text-fg">فحص حضور رقم (/contact-presence)</h3>
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="رقم الهاتف"
                    value={presencePhone}
                    onChange={(e) => setPresencePhone(e.target.value)}
                    placeholder="2010XXXXXXXX"
                  />
                </div>
                <Button variant="secondary" onClick={handleCheckPresence} isLoading={busy}>فحص</Button>
              </div>
              {presenceResult !== null && (
                <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-xs">
                  {JSON.stringify(presenceResult, null, 2)}
                </pre>
              )}
            </Card>
          </div>
        </div>
      )}

      {tab === 'webhooks' && (
        <div className="space-y-4">
          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-fg">إعدادات Webhook في WAAPI (/webhook-settings)</h3>
            <form onSubmit={handleSaveWebhook} className="flex flex-wrap items-end gap-2">
              <div className="min-w-[260px] flex-1">
                <Input
                  label="Webhook URL"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  placeholder="https://your-domain.com/api/v1/integrations/webhooks/waapi"
                />
              </div>
              <Button type="submit" isLoading={busy}>تحديث Webhook</Button>
            </form>
            {webhookRaw !== null && (
              <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-xs">
                {JSON.stringify(webhookRaw, null, 2)}
              </pre>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h3 className="text-sm font-bold text-fg">تتبع حالة رسالة (/messages/status)</h3>
              <div className="flex items-end gap-2">
                <Input
                  label="Message ID"
                  value={statusMessageId}
                  onChange={(e) => setStatusMessageId(e.target.value)}
                  placeholder="89"
                />
                <Button variant="secondary" onClick={handleCheckMsgStatus} isLoading={busy}>فحص الحالة</Button>
              </div>
            </div>
            {statusCheckResult !== null && (
              <pre className="overflow-x-auto rounded bg-surface-muted p-3 text-xs">
                {JSON.stringify(statusCheckResult, null, 2)}
              </pre>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-fg">سجل رسائل واتساب ({logs.length})</h3>
              <Button size="sm" variant="secondary" onClick={loadWebhooksAndLogs} isLoading={busy}>تحديث</Button>
            </div>
            {logs.length === 0 ? (
              <p className="text-xs text-fg-muted">لا توجد رسائل مسجلة بعد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-border-subtle text-fg-muted">
                    <tr>
                      <th className="py-2 pl-3">الرقم</th>
                      <th className="py-2 pl-3">الحدث / القالب</th>
                      <th className="py-2 pl-3">الحالة</th>
                      <th className="py-2 pl-3">معرف المزود</th>
                      <th className="py-2">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="ltr-isolate py-2 pl-3 font-mono">{log.recipient_phone}</td>
                        <td className="py-2 pl-3">{log.event_key} · {log.template_name}</td>
                        <td className="py-2 pl-3">
                          <Badge variant={log.status === 'sent' ? 'success' : log.status === 'failed' ? 'danger' : 'neutral'} size="sm">
                            {log.status}
                          </Badge>
                        </td>
                        <td className="ltr-isolate py-2 pl-3 font-mono">{log.provider_message_id ?? '—'}</td>
                        <td className="py-2 text-fg-muted">{formatDate(log.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        isOpen={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        onConfirm={handleDisconnect}
        title="فصل ربط WAAPI؟"
        description="سيتم حذف مفاتيح Auth Key و App Key وتعطيل الإرسال عبر WAAPI لهذه المؤسسة."
        confirmText="فصل الربط"
        isDestructive
        isLoading={busy}
      />
    </div>
  );
}
