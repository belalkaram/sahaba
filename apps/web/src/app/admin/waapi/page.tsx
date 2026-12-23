'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  KeyRound,
  PlugZap,
  QrCode,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import { PageHeader } from '../../../components/ui/page-header';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog';
import { ApiError } from '../../../lib/api-client';
import { formatDate } from '../../../lib/format';
import { adminApi, type StaffListItem } from '../../../lib/admin-api';
import {
  waapiApi,
  type WaapiLogEntry,
  type WaapiSettingsStatus,
} from '../../../features/waapi/api';

type TabKey = 'settings' | 'send' | 'devices';
type SendTargetMode = 'teachers' | 'direct';

interface Notice {
  tone: 'success' | 'danger';
  text: string;
}

interface SendFailure {
  label: string;
  reason: string;
}

function extractList(raw: unknown): Record<string, unknown>[] {
  if (Array.isArray(raw)) return raw as Record<string, unknown>[];
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data as Record<string, unknown>[];
    if (Array.isArray(obj.devices)) return obj.devices as Record<string, unknown>[];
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

function extractDeviceStatusLabel(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return 'غير معروف';
  const obj = raw as Record<string, unknown>;
  const data = (obj.data && typeof obj.data === 'object' ? obj.data : obj) as Record<string, unknown>;
  const value = data.status ?? data.state ?? obj.status ?? obj.state;
  if (typeof value !== 'string' || !value.trim()) return 'غير معروف';
  const lower = value.toLowerCase();
  if (lower.includes('connect') || lower === 'ready' || lower === 'authenticated') return 'متصل';
  if (lower.includes('disconnect') || lower === 'offline') return 'غير متصل';
  if (lower.includes('qr') || lower.includes('scan') || lower.includes('wait')) return 'بانتظار مسح QR';
  return value;
}

function formatEventLabel(eventKey: string): string {
  if (eventKey.startsWith('admin.waapi.')) return 'رسالة مباشرة';
  const map: Record<string, string> = {
    payment_submitted: 'طلب دفع جديد',
    payment_approved: 'قبول دفعة',
    payment_rejected: 'رفض دفعة',
    student_signed_up: 'تسجيل طالب جديد',
    instalment_overdue_staff: 'قسط متأخر',
    support_session_started: 'بدء جلسة دعم',
    grade_published: 'نشر درجة',
    attendance_absent: 'تسجيل غياب',
    attendance_late: 'تسجيل تأخير',
    homework_missing: 'واجب غير مسلّم',
    announcement: 'تعميم',
  };
  return map[eventKey] ?? eventKey;
}

function extractLoggedMessage(log: WaapiLogEntry): string {
  const msg = log.parameters && typeof log.parameters.message === 'string' ? log.parameters.message.trim() : '';
  return msg || log.template_name || '—';
}

export default function AdminWaapiPage() {
  const [tab, setTab] = useState<TabKey>('settings');
  const [status, setStatus] = useState<WaapiSettingsStatus | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  // Settings
  const [authKey, setAuthKey] = useState('');
  const [appKey, setAppKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://waapi.octopusteam.net/api');
  const [enabled, setEnabled] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  // Send to teachers / direct
  const [targetMode, setTargetMode] = useState<SendTargetMode>('teachers');
  const [teachers, setTeachers] = useState<StaffListItem[]>([]);
  const [teachersLoaded, setTeachersLoaded] = useState(false);
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [directPhone, setDirectPhone] = useState('');
  const [messageText, setMessageText] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [sendSummary, setSendSummary] = useState<{ sent: number; total: number; failures: SendFailure[] } | null>(null);

  // Devices & logs
  const [devices, setDevices] = useState<Record<string, unknown>[]>([]);
  const [newDeviceName, setNewDeviceName] = useState('');
  const [qrPreview, setQrPreview] = useState<{ deviceId: string; qr: string | null } | null>(null);
  const [deviceStatuses, setDeviceStatuses] = useState<Record<string, string>>({});
  const [logs, setLogs] = useState<WaapiLogEntry[]>([]);

  const showError = (err: unknown, fallback: string) => {
    const msg = err instanceof ApiError ? err.message : fallback;
    setNotice({ tone: 'danger', text: msg });
  };

  const loadSettings = useCallback(async () => {
    try {
      const s = await waapiApi.settings();
      setStatus(s);
      setBaseUrl(s.base_url || 'https://waapi.octopusteam.net/api');
      setEnabled(s.enabled);
    } catch (err) {
      showError(err, 'تعذر تحميل إعدادات WAAPI.');
    }
  }, []);

  const loadTeachers = useCallback(async () => {
    try {
      const res = await adminApi.getStaff({ staff_type: 'teacher' });
      const rows = res.staff ?? [];
      setTeachers(rows);
      setTeachersLoaded(true);
      setSelectedTeacherIds((prev) => {
        const validIds = new Set(
          rows.filter((t) => Boolean(t.user?.phone?.trim())).map((t) => t.id)
        );
        return prev.filter((id) => validIds.has(id));
      });
    } catch (err) {
      showError(err, 'تعذر تحميل قائمة المدرسين.');
    }
  }, []);

  const loadDevices = useCallback(async () => {
    setBusy(true);
    try {
      const res = await waapiApi.listDevices();
      setDevices(extractList(res));
    } catch (err) {
      showError(err, 'تعذر جلب الأجهزة.');
    } finally {
      setBusy(false);
    }
  }, []);

  const loadLogs = useCallback(async () => {
    try {
      setLogs(await waapiApi.logs());
    } catch (err) {
      showError(err, 'تعذر تحميل سجل الرسائل.');
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const teachersWithPhone = useMemo(
    () => teachers.filter((t) => Boolean(t.user?.phone?.trim())),
    [teachers]
  );

  const handleAuthKeyChange = (value: string) => {
    setAuthKey(value);
    if (!status?.configured && value.trim().length > 0 && !enabled) {
      setEnabled(true);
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
      });
      setStatus(updated);
      setEnabled(updated.enabled);
      setAuthKey('');
      setAppKey('');
      setNotice({
        tone: 'success',
        text: updated.enabled
          ? 'تم حفظ البيانات وتفعيل الإرسال عبر WAAPI بنجاح.'
          : 'تم حفظ إعدادات WAAPI بنجاح.',
      });
    } catch (err) {
      showError(err, 'تعذر حفظ الإعدادات.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestConnection = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await waapiApi.listDevices();
      const list = extractList(res);
      setDevices(list);
      setNotice({
        tone: 'success',
        text: list.length > 0
          ? `الاتصال ناجح — يوجد ${list.length} جهاز مرتبط في حساب WAAPI.`
          : 'الاتصال ناجح بمفتاح WAAPI، ولكن لا توجد أجهزة مرتبطة بعد.',
      });
    } catch (err) {
      showError(err, 'فشل الاتصال بخدمة WAAPI. تحقق من Auth Key و Base URL.');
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
      setDevices([]);
      setQrPreview(null);
      setNotice({ tone: 'success', text: 'تم فصل ربط WAAPI وحذف المفاتيح.' });
    } catch (err) {
      showError(err, 'تعذر فصل الربط.');
    } finally {
      setBusy(false);
      setDisconnectOpen(false);
    }
  };

  const toggleTeacher = (id: string) => {
    setSelectedTeacherIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectAllTeachers = () => {
    setSelectedTeacherIds(teachersWithPhone.map((t) => t.id));
  };

  const clearTeacherSelection = () => {
    setSelectedTeacherIds([]);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedMessage = messageText.trim();
    const trimmedFile = fileUrl.trim();
    if (!trimmedMessage && !trimmedFile) {
      setNotice({ tone: 'danger', text: 'اكتب نص الرسالة أو أضف رابط ملف.' });
      return;
    }

    const type: 'text' | 'media' = trimmedFile ? 'media' : 'text';

    if (targetMode === 'direct') {
      const phone = directPhone.trim();
      if (!phone) {
        setNotice({ tone: 'danger', text: 'أدخل رقم الهاتف أولاً.' });
        return;
      }

      setBusy(true);
      setNotice(null);
      setSendSummary(null);
      try {
        await waapiApi.sendMessage({
          to: phone,
          type,
          message: trimmedMessage || undefined,
          file: trimmedFile || undefined,
        });
        setNotice({ tone: 'success', text: 'تم إرسال الرسالة بنجاح عبر WAAPI.' });
        setMessageText('');
        setFileUrl('');
        void loadLogs();
      } catch (err) {
        showError(err, 'فشل إرسال الرسالة.');
      } finally {
        setBusy(false);
      }
      return;
    }

    const targets = teachersWithPhone.filter((t) => selectedTeacherIds.includes(t.id));
    if (targets.length === 0) {
      setNotice({ tone: 'danger', text: 'اختر معلماً واحداً على الأقل لديه رقم جوال.' });
      return;
    }

    setBusy(true);
    setNotice(null);
    setSendSummary(null);

    let sent = 0;
    const failures: SendFailure[] = [];

    for (const teacher of targets) {
      const phone = teacher.user?.phone?.trim() ?? '';
      const name = teacher.user?.name ?? phone;
      try {
        await waapiApi.sendMessage({
          to: phone,
          recipient_user_id: teacher.user?.id,
          type,
          message: trimmedMessage || undefined,
          file: trimmedFile || undefined,
        });
        sent += 1;
      } catch (err) {
        const reason = err instanceof ApiError ? err.message : 'فشل الإرسال';
        failures.push({ label: name, reason });
      }
    }

    setSendSummary({ sent, total: targets.length, failures });
    setNotice({
      tone: failures.length === 0 ? 'success' : 'danger',
      text: `تم إرسال الرسالة إلى ${sent} من ${targets.length} معلم`,
    });
    if (failures.length === 0) {
      setMessageText('');
      setFileUrl('');
    }
    void loadLogs();
    setBusy(false);
  };

  const handleCreateDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceName.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await waapiApi.createDevice(newDeviceName.trim());
      setNewDeviceName('');
      setNotice({ tone: 'success', text: 'تم إنشاء الجهاز بنجاح.' });
      await loadDevices();
    } catch (err) {
      showError(err, 'تعذر إنشاء الجهاز.');
    } finally {
      setBusy(false);
    }
  };

  const handleGetQr = async (uuid: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const raw = await waapiApi.getDeviceQr(uuid);
      setQrPreview({ deviceId: uuid, qr: extractQrValue(raw) });
    } catch (err) {
      showError(err, 'تعذر جلب رمز QR.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeviceStatus = async (uuid: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const raw = await waapiApi.getDeviceStatus(uuid);
      setDeviceStatuses((prev) => ({ ...prev, [uuid]: extractDeviceStatusLabel(raw) }));
    } catch (err) {
      showError(err, 'تعذر فحص حالة الجهاز.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDevice = async (uuid: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await waapiApi.deleteDevice(uuid);
      setNotice({ tone: 'success', text: 'تم حذف الجهاز.' });
      if (qrPreview?.deviceId === uuid) setQrPreview(null);
      await loadDevices();
    } catch (err) {
      showError(err, 'تعذر حذف الجهاز.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'settings', label: 'الإعدادات والربط', icon: <KeyRound size={16} /> },
    { key: 'send', label: 'إرسال للمدرسين', icon: <Send size={16} /> },
    { key: 'devices', label: 'الأجهزة وسجل الرسائل', icon: <Smartphone size={16} /> },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="ربط واتساب (WAAPI)"
        description="أدخل بيانات الربط لإرسال رسائل واتساب والتنبيهات مباشرة إلى المدرسين بدون الحاجة إلى Webhooks."
        breadcrumbs={[
          { label: 'لوحة المؤسسة', href: '/admin' },
          { label: 'التكاملات', href: '/admin/integrations' },
          { label: 'WAAPI' },
        ]}
        actions={
          status && (
            <Badge
              variant={status.effective_enabled || status.enabled ? 'success' : status.configured ? 'warning' : 'neutral'}
              size="sm"
            >
              {status.enabled
                ? 'مفعّل'
                : status.using_platform_account
                  ? 'مفعّل (حساب المنصة)'
                  : status.configured
                    ? 'مربوط (متوقف)'
                    : 'غير مربوط'}
            </Badge>
          )
        }
      />

      {status?.using_platform_account && (
        <div className="rounded-md border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-fg">
          يتم الإرسال حالياً عبر حساب WAAPI المشترك للمنصة — يمكنك إضافة مفاتيحك الخاصة إذا أردت.
        </div>
      )}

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
              if (t.key === 'send' && !teachersLoaded) void loadTeachers();
              if (t.key === 'devices') {
                void loadLogs();
                if (status?.configured) void loadDevices();
              }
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
              onChange={(e) => handleAuthKeyChange(e.target.value)}
              placeholder={status?.auth_key_masked ? `محفوظ (${status.auth_key_masked})` : 'أدخل Auth Key من حساب WAAPI'}
              helperText="بمجرد حفظ المفتاح يتفعل الإرسال التلقائي عبر WAAPI مباشرة."
            />
            <Input
              label="App Key (اختياري)"
              type="password"
              value={appKey}
              onChange={(e) => setAppKey(e.target.value)}
              placeholder={status?.app_key_masked ? `محفوظ (${status.app_key_masked})` : 'اتركه فارغاً للإرسال التلقائي'}
              helperText="عند إضافته يتم الإرسال عبر تطبيقك المحدد تلقائياً."
            />
            <div className="md:col-span-2">
              <Input
                label="Base URL"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://waapi.octopusteam.net/api"
              />
            </div>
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
                حفظ وتفعيل
              </Button>
              {status?.configured && (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    isLoading={busy}
                    icon={<PlugZap size={16} />}
                    onClick={handleTestConnection}
                  >
                    اختبار الاتصال
                  </Button>
                  <Button type="button" variant="danger" onClick={() => setDisconnectOpen(true)} disabled={busy}>
                    فصل وحذف المفاتيح
                  </Button>
                </>
              )}
            </div>
          </form>
        </Card>
      )}

      {tab === 'send' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={targetMode === 'teachers' ? 'primary' : 'secondary'}
              icon={<Users size={15} />}
              onClick={() => setTargetMode('teachers')}
            >
              إرسال للمدرسين
            </Button>
            <Button
              size="sm"
              variant={targetMode === 'direct' ? 'primary' : 'secondary'}
              icon={<Send size={15} />}
              onClick={() => setTargetMode('direct')}
            >
              إرسال لرقم مباشر
            </Button>
          </div>

          <Card className="space-y-4">
            <form onSubmit={handleSend} className="space-y-4">
              {targetMode === 'teachers' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-fg">
                      اختر المدرسين ({selectedTeacherIds.length} من {teachersWithPhone.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="secondary" onClick={selectAllTeachers}>
                        تحديد الكل
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={clearTeacherSelection}>
                        إلغاء التحديد
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        icon={<RefreshCw size={14} />}
                        onClick={() => void loadTeachers()}
                      >
                        تحديث القائمة
                      </Button>
                    </div>
                  </div>

                  {teachers.length === 0 ? (
                    <p className="rounded-md border border-border-subtle bg-surface-muted p-4 text-xs text-fg-muted">
                      لا يوجد مدرسون مسجلون في المؤسسة حالياً.
                    </p>
                  ) : (
                    <div className="max-h-72 divide-y divide-border-subtle overflow-y-auto rounded-md border border-border-subtle">
                      {teachers.map((teacher) => {
                        const phone = teacher.user?.phone?.trim() ?? '';
                        const hasPhone = phone.length > 0;
                        const checked = selectedTeacherIds.includes(teacher.id);
                        return (
                          <label
                            key={teacher.id}
                            className={`flex items-center justify-between gap-3 px-4 py-3 text-sm ${
                              hasPhone ? 'cursor-pointer hover:bg-surface-muted' : 'opacity-60'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!hasPhone}
                                onChange={() => toggleTeacher(teacher.id)}
                                className="h-4 w-4 rounded border-border"
                              />
                              <div>
                                <p className="font-semibold text-fg">{teacher.user?.name ?? 'معلم'}</p>
                                {hasPhone && (
                                  <p className="ltr-isolate font-mono text-xs text-fg-muted">{phone}</p>
                                )}
                              </div>
                            </div>
                            {!hasPhone && (
                              <Badge variant="warning" size="sm">لا يوجد رقم جوال</Badge>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <Input
                  label="رقم الهاتف"
                  value={directPhone}
                  onChange={(e) => setDirectPhone(e.target.value)}
                  placeholder="01012345678 أو 0501234567 أو رقم دولي"
                  helperText="يتم تحويل الأرقام المصرية والسعودية تلقائياً إلى الصيغة الدولية."
                />
              )}

              <div>
                <label htmlFor="waapi-message" className="mb-1 block text-xs font-medium text-fg-muted">
                  نص الرسالة
                </label>
                <textarea
                  id="waapi-message"
                  rows={4}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg"
                  placeholder="اكتب الرسالة التي تريد إرسالها..."
                />
              </div>

              <Input
                label="رابط ملف أو صورة (اختياري)"
                value={fileUrl}
                onChange={(e) => setFileUrl(e.target.value)}
                placeholder="https://example.com/file.pdf"
              />

              <div className="flex items-center gap-3">
                <Button type="submit" isLoading={busy} icon={<Send size={15} />}>
                  {targetMode === 'teachers' ? 'إرسال للمدرسين المحددين' : 'إرسال الآن'}
                </Button>
              </div>
            </form>

            {sendSummary && (
              <div className="space-y-2 rounded-md border border-border-subtle bg-surface-muted p-4 text-sm">
                <p className="font-bold text-fg">
                  ملخص الإرسال: تم إرسال الرسالة إلى {sendSummary.sent} من {sendSummary.total} معلم
                </p>
                {sendSummary.failures.length > 0 && (
                  <ul className="space-y-1 text-xs text-danger">
                    {sendSummary.failures.map((f, idx) => (
                      <li key={`${f.label}-${idx}`}>
                        {f.label}: {f.reason}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Card>
        </div>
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
              <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={() => void loadDevices()} isLoading={busy}>
                تحديث الأجهزة
              </Button>
            </div>
          </Card>

          {qrPreview && (
            <Card className="space-y-3 border-primary/40">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-fg">رمز QR للجهاز</h3>
                <Button size="sm" variant="ghost" onClick={() => setQrPreview(null)}>إغلاق</Button>
              </div>
              {qrPreview.qr && (qrPreview.qr.startsWith('data:image') || qrPreview.qr.startsWith('http')) ? (
                <img src={qrPreview.qr} alt="WAAPI QR Code" className="h-56 w-56 rounded border border-border bg-surface-raised p-2" />
              ) : (
                <p className="text-xs text-fg-muted">
                  لم يرجع رمز QR كصورة لهذا الجهاز. تأكد أن الجهاز غير متصل بالفعل ثم حاول مرة أخرى.
                </p>
              )}
            </Card>
          )}

          <Card className="space-y-3">
            <h3 className="text-sm font-bold text-fg">الأجهزة المرتبطة ({devices.length})</h3>
            {devices.length === 0 ? (
              <p className="text-xs text-fg-muted">لا توجد أجهزة معروضة. تأكد من حفظ Auth Key ثم اضغط تحديث الأجهزة.</p>
            ) : (
              <div className="divide-y divide-border-subtle">
                {devices.map((d, idx) => {
                  const uuid = String(d.uuid ?? d.id ?? idx);
                  const name = String(d.name ?? d.phone ?? uuid);
                  const rawStatus = deviceStatuses[uuid] ?? String(d.status ?? 'غير معروف');
                  return (
                    <div key={uuid} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-semibold text-fg">{name}</p>
                          <Badge
                            variant={rawStatus === 'متصل' ? 'success' : rawStatus === 'غير متصل' ? 'danger' : 'neutral'}
                            size="sm"
                          >
                            {rawStatus}
                          </Badge>
                        </div>
                        <p className="ltr-isolate font-mono text-xs text-fg-muted">{uuid}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" variant="secondary" icon={<QrCode size={14} />} onClick={() => void handleGetQr(uuid)}>
                          جلب QR
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => void handleDeviceStatus(uuid)}>
                          فحص الحالة
                        </Button>
                        <Button size="sm" variant="danger" icon={<Trash2 size={14} />} onClick={() => void handleDeleteDevice(uuid)}>
                          حذف
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-fg">سجل الرسائل ({logs.length})</h3>
              <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={() => void loadLogs()}>
                تحديث السجل
              </Button>
            </div>
            {logs.length === 0 ? (
              <p className="text-xs text-fg-muted">لا توجد رسائل مسجلة بعد.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="border-b border-border-subtle text-fg-muted">
                    <tr>
                      <th className="py-2 pl-3">الرقم</th>
                      <th className="py-2 pl-3">النوع</th>
                      <th className="py-2 pl-3">الرسالة</th>
                      <th className="py-2 pl-3">الحالة</th>
                      <th className="py-2">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {logs.map((log) => (
                      <tr key={log.id}>
                        <td className="ltr-isolate py-2 pl-3 font-mono">{log.recipient_phone}</td>
                        <td className="py-2 pl-3 text-fg-muted">{formatEventLabel(log.event_key)}</td>
                        <td className="max-w-xs py-2 pl-3">
                          <p className="truncate text-fg" title={extractLoggedMessage(log)}>
                            {extractLoggedMessage(log)}
                          </p>
                          {log.error && (
                            <p className="mt-0.5 text-danger">{log.error}</p>
                          )}
                        </td>
                        <td className="py-2 pl-3">
                          <Badge variant={log.status === 'sent' ? 'success' : log.status === 'failed' ? 'danger' : 'neutral'} size="sm">
                            {log.status === 'sent' ? 'تم الإرسال' : log.status === 'failed' ? 'فشل' : log.status}
                          </Badge>
                        </td>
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
