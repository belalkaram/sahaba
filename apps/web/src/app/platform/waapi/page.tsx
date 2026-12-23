'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, CheckCircle2, KeyRound, PlugZap, RefreshCw, Send, Users } from 'lucide-react';
import { PageHeader } from '../../../components/ui/page-header';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog';
import { ApiError } from '../../../lib/api-client';
import {
  platformApi,
  type PlatformWaapiOrgRecipient,
  type PlatformWaapiSendResult,
  type PlatformWaapiStatus,
  type PlatformWaapiTeacherRecipient,
} from '../../../lib/platform-api';

type TabKey = 'settings' | 'organizations' | 'teachers';
type TeacherMode = 'list' | 'direct';

interface Notice {
  tone: 'success' | 'danger';
  text: string;
}

function extractDeviceCount(raw: unknown): number {
  if (Array.isArray(raw)) return raw.length;
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (Array.isArray(obj.data)) return obj.data.length;
    if (Array.isArray(obj.devices)) return obj.devices.length;
  }
  return 0;
}

export default function PlatformWaapiPage() {
  const [tab, setTab] = useState<TabKey>('settings');
  const [status, setStatus] = useState<PlatformWaapiStatus | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);

  // Settings
  const [authKey, setAuthKey] = useState('');
  const [appKey, setAppKey] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://waapi.octopusteam.net/api');
  const [enabled, setEnabled] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);

  // Recipients
  const [organizations, setOrganizations] = useState<PlatformWaapiOrgRecipient[]>([]);
  const [teachers, setTeachers] = useState<PlatformWaapiTeacherRecipient[]>([]);
  const [recipientsLoaded, setRecipientsLoaded] = useState(false);
  const [orgSearch, setOrgSearch] = useState('');
  const [teacherSearch, setTeacherSearch] = useState('');
  const [selectedOrgIds, setSelectedOrgIds] = useState<string[]>([]);
  const [selectedTeacherKeys, setSelectedTeacherKeys] = useState<string[]>([]);
  const [teacherMode, setTeacherMode] = useState<TeacherMode>('list');
  const [directPhone, setDirectPhone] = useState('');

  // Composer
  const [messageText, setMessageText] = useState('');
  const [fileUrl, setFileUrl] = useState('');
  const [sendResult, setSendResult] = useState<PlatformWaapiSendResult | null>(null);

  const showError = (err: unknown, fallback: string) => {
    setNotice({ tone: 'danger', text: err instanceof ApiError ? err.message : fallback });
  };

  const loadSettings = useCallback(async () => {
    try {
      const s = await platformApi.getWaapiSettings();
      setStatus(s);
      setBaseUrl(s.base_url || 'https://waapi.octopusteam.net/api');
      setEnabled(s.enabled);
    } catch (err) {
      showError(err, 'تعذر تحميل إعدادات WAAPI للمنصة.');
    }
  }, []);

  const loadRecipients = useCallback(async () => {
    setBusy(true);
    try {
      const data = await platformApi.getWaapiRecipients();
      setOrganizations(data.organizations ?? []);
      setTeachers(data.teachers ?? []);
      setRecipientsLoaded(true);
    } catch (err) {
      showError(err, 'تعذر تحميل قائمة المؤسسات والمدرسين.');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const filteredOrgs = useMemo(() => {
    const q = orgSearch.trim().toLowerCase();
    if (!q) return organizations;
    return organizations.filter(
      (o) =>
        o.name.toLowerCase().includes(q) ||
        o.slug.toLowerCase().includes(q) ||
        (o.owner_name ?? '').toLowerCase().includes(q) ||
        (o.owner_phone ?? '').toLowerCase().includes(q)
    );
  }, [organizations, orgSearch]);

  const filteredTeachers = useMemo(() => {
    const q = teacherSearch.trim().toLowerCase();
    if (!q) return teachers;
    return teachers.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.tenant_name.toLowerCase().includes(q) ||
        (t.phone ?? '').toLowerCase().includes(q)
    );
  }, [teachers, teacherSearch]);

  const teacherKey = (t: PlatformWaapiTeacherRecipient) => `${t.tenant_id}:${t.user_id}`;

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
      const updated = await platformApi.updateWaapiSettings({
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
          ? 'تم حفظ مفاتيح حساب المنصة وتفعيل الإرسال المشترك بنجاح.'
          : 'تم حفظ إعدادات حساب المنصة.',
      });
    } catch (err) {
      showError(err, 'تعذر حفظ إعدادات WAAPI.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestConnection = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const raw = await platformApi.listWaapiDevices();
      const count = extractDeviceCount(raw);
      setNotice({
        tone: 'success',
        text: count > 0
          ? `الاتصال ناجح — يوجد ${count} جهاز مرتبط بحساب المنصة.`
          : 'الاتصال ناجح، ولكن لا توجد أجهزة مرتبطة بعد في حساب WAAPI.',
      });
    } catch (err) {
      showError(err, 'فشل الاتصال بخدمة WAAPI.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    setBusy(true);
    try {
      const updated = await platformApi.disconnectWaapi();
      setStatus(updated);
      setEnabled(false);
      setNotice({ tone: 'success', text: 'تم فصل حساب WAAPI الخاص بالمنصة.' });
    } catch (err) {
      showError(err, 'تعذر فصل الحساب.');
    } finally {
      setBusy(false);
      setDisconnectOpen(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const message = messageText.trim();
    const file = fileUrl.trim();
    if (!message && !file) {
      setNotice({ tone: 'danger', text: 'اكتب نص الرسالة أو أضف رابط ملف.' });
      return;
    }

    setBusy(true);
    setNotice(null);
    setSendResult(null);

    try {
      if (tab === 'organizations') {
        const targets = organizations
          .filter((o) => selectedOrgIds.includes(o.id) && Boolean(o.owner_phone?.trim()))
          .map((o) => ({
            phone: o.owner_phone!.trim(),
            name: o.name,
            tenant_id: o.id,
          }));

        if (targets.length === 0) {
          setNotice({ tone: 'danger', text: 'اختر مؤسسة واحدة على الأقل لديها رقم جوال.' });
          setBusy(false);
          return;
        }

        const res = await platformApi.sendWaapiMessages({
          recipients: targets,
          message: message || undefined,
          file: file || undefined,
        });
        setSendResult(res);
        setNotice({
          tone: res.failed === 0 ? 'success' : 'danger',
          text: `تم الإرسال إلى ${res.sent} من ${res.sent + res.failed} مؤسسة`,
        });
        if (res.failed === 0) {
          setMessageText('');
          setFileUrl('');
        }
        return;
      }

      if (teacherMode === 'direct') {
        if (!directPhone.trim()) {
          setNotice({ tone: 'danger', text: 'أدخل رقم الهاتف أولاً.' });
          setBusy(false);
          return;
        }
        const res = await platformApi.sendWaapiMessages({
          to: directPhone.trim(),
          message: message || undefined,
          file: file || undefined,
        });
        setSendResult(res);
        setNotice({
          tone: res.failed === 0 ? 'success' : 'danger',
          text: res.failed === 0 ? 'تم إرسال الرسالة بنجاح.' : 'فشل إرسال الرسالة.',
        });
        if (res.failed === 0) {
          setMessageText('');
          setFileUrl('');
        }
        return;
      }

      const targets = teachers
        .filter((t) => selectedTeacherKeys.includes(teacherKey(t)) && Boolean(t.phone?.trim()))
        .map((t) => ({
          phone: t.phone!.trim(),
          name: `${t.name} (${t.tenant_name})`,
          tenant_id: t.tenant_id,
          user_id: t.user_id,
        }));

      if (targets.length === 0) {
        setNotice({ tone: 'danger', text: 'اختر معلماً واحداً على الأقل لديه رقم جوال.' });
        setBusy(false);
        return;
      }

      const res = await platformApi.sendWaapiMessages({
        recipients: targets,
        message: message || undefined,
        file: file || undefined,
      });
      setSendResult(res);
      setNotice({
        tone: res.failed === 0 ? 'success' : 'danger',
        text: `تم الإرسال إلى ${res.sent} من ${res.sent + res.failed} معلم`,
      });
      if (res.failed === 0) {
        setMessageText('');
        setFileUrl('');
      }
    } catch (err) {
      showError(err, 'تعذر إرسال الرسائل عبر WAAPI.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'settings', label: 'إعدادات حساب المنصة', icon: <KeyRound size={16} /> },
    { key: 'organizations', label: 'إرسال للمؤسسات', icon: <Building2 size={16} /> },
    { key: 'teachers', label: 'إرسال للمدرسين أو رقم مباشر', icon: <Users size={16} /> },
  ];

  const renderComposer = (buttonLabel: string) => (
    <div className="space-y-4 border-t border-border-subtle pt-4">
      <div>
        <label htmlFor="platform-waapi-message" className="mb-1 block text-xs font-medium text-fg-muted">
          نص الرسالة
        </label>
        <textarea
          id="platform-waapi-message"
          rows={4}
          value={messageText}
          onChange={(e) => setMessageText(e.target.value)}
          className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg"
          placeholder="اكتب الرسالة..."
        />
      </div>
      <Input
        label="رابط ملف أو صورة (اختياري)"
        value={fileUrl}
        onChange={(e) => setFileUrl(e.target.value)}
        placeholder="https://example.com/file.pdf"
      />
      <Button type="submit" isLoading={busy} icon={<Send size={15} />}>
        {buttonLabel}
      </Button>
      {sendResult && (
        <div className="space-y-2 rounded-md border border-border-subtle bg-surface-muted p-4 text-sm">
          <p className="font-bold text-fg">
            ملخص الإرسال: نجح {sendResult.sent} · فشل {sendResult.failed}
          </p>
          {sendResult.results.some((r) => r.status === 'failed') && (
            <ul className="space-y-1 text-xs text-danger">
              {sendResult.results
                .filter((r) => r.status === 'failed')
                .map((r, i) => (
                  <li key={`${r.phone}-${i}`}>
                    {r.name}: {r.error ?? 'فشل الإرسال'}
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="رسائل واتساب (WAAPI)"
        description="إدارة حساب WAAPI المشترك للمنصة وإرسال الرسائل مباشرة للمؤسسات والمدرسين بدون الحاجة إلى Webhooks."
        breadcrumbs={[
          { label: 'نظرة عامة', href: '/platform/dashboard' },
          { label: 'رسائل واتساب (WAAPI)' },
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
              setSendResult(null);
              if (t.key !== 'settings' && !recipientsLoaded) {
                void loadRecipients();
              }
            }}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {tab === 'settings' && (
        <Card className="space-y-4">
          <div className="rounded-md border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-fg">
            حفظ مفاتيح WAAPI هنا يفعّل حساب المنصة لإرسال الرسائل للمؤسسات والمدرسين، كما يُستخدم تلقائياً لأي أكاديمية أو معلم لم يضف مفاتيحه الخاصة لإرسال الرسائل والأكواد للطلاب.
          </div>
          <form onSubmit={handleSaveSettings} className="grid gap-4 md:grid-cols-2">
            <Input
              label="Auth Key"
              type="password"
              value={authKey}
              onChange={(e) => handleAuthKeyChange(e.target.value)}
              placeholder={status?.auth_key_masked ? `محفوظ (${status.auth_key_masked})` : 'أدخل Auth Key لحساب المنصة'}
              helperText={status?.source === 'env' ? 'يُقرأ حالياً من متغيرات البيئة.' : 'يُخزّن مشفراً في قاعدة بيانات المنصة.'}
            />
            <Input
              label="App Key (اختياري)"
              type="password"
              value={appKey}
              onChange={(e) => setAppKey(e.target.value)}
              placeholder={status?.app_key_masked ? `محفوظ (${status.app_key_masked})` : 'اتركه فارغاً للإرسال التلقائي'}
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
                id="platform-waapi-enabled"
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 rounded border-border"
              />
              <label htmlFor="platform-waapi-enabled" className="text-sm font-medium text-fg">
                تفعيل حساب WAAPI المشترك للمنصة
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
                    onClick={() => void handleTestConnection()}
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

      {tab === 'organizations' && (
        <Card className="space-y-4">
          <form onSubmit={handleSend} className="space-y-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-[240px] flex-1">
                <Input
                  label="بحث في المؤسسات"
                  value={orgSearch}
                  onChange={(e) => setOrgSearch(e.target.value)}
                  placeholder="اسم المؤسسة أو المعرّف أو الجوال..."
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setSelectedOrgIds(
                      filteredOrgs.filter((o) => Boolean(o.owner_phone?.trim())).map((o) => o.id)
                    )
                  }
                >
                  تحديد الكل
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedOrgIds([])}>
                  إلغاء التحديد
                </Button>
                <Button type="button" size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={() => void loadRecipients()}>
                  تحديث
                </Button>
              </div>
            </div>

            {filteredOrgs.length === 0 ? (
              <p className="rounded-md border border-border-subtle bg-surface-muted p-4 text-xs text-fg-muted">
                لا توجد مؤسسات مطابقة.
              </p>
            ) : (
              <div className="max-h-72 divide-y divide-border-subtle overflow-y-auto rounded-md border border-border-subtle">
                {filteredOrgs.map((org) => {
                  const hasPhone = Boolean(org.owner_phone?.trim());
                  return (
                    <label
                      key={org.id}
                      className={`flex items-center justify-between gap-3 px-4 py-3 text-sm ${
                        hasPhone ? 'cursor-pointer hover:bg-surface-muted' : 'opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="checkbox"
                          disabled={!hasPhone}
                          checked={selectedOrgIds.includes(org.id)}
                          onChange={() =>
                            setSelectedOrgIds((prev) =>
                              prev.includes(org.id) ? prev.filter((id) => id !== org.id) : [...prev, org.id]
                            )
                          }
                          className="h-4 w-4 rounded border-border"
                        />
                        <div>
                          <p className="font-semibold text-fg">{org.name}</p>
                          <p className="text-xs text-fg-muted">
                            <span className="ltr-isolate font-mono">{org.slug}</span>
                            {org.owner_name ? ` · ${org.owner_name}` : ''}
                            {hasPhone ? ` · ${org.owner_phone}` : ''}
                          </p>
                        </div>
                      </div>
                      {!hasPhone && <Badge variant="warning" size="sm">لا يوجد رقم جوال</Badge>}
                    </label>
                  );
                })}
              </div>
            )}

            {renderComposer('إرسال للمؤسسات المحددة')}
          </form>
        </Card>
      )}

      {tab === 'teachers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant={teacherMode === 'list' ? 'primary' : 'secondary'} onClick={() => setTeacherMode('list')}>
              قائمة المدرسين
            </Button>
            <Button size="sm" variant={teacherMode === 'direct' ? 'primary' : 'secondary'} onClick={() => setTeacherMode('direct')}>
              رقم مباشر
            </Button>
          </div>

          <Card className="space-y-4">
            <form onSubmit={handleSend} className="space-y-4">
              {teacherMode === 'list' ? (
                <>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="min-w-[240px] flex-1">
                      <Input
                        label="بحث في المدرسين"
                        value={teacherSearch}
                        onChange={(e) => setTeacherSearch(e.target.value)}
                        placeholder="اسم المعلم أو الأكاديمية أو الجوال..."
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          setSelectedTeacherKeys(
                            filteredTeachers.filter((t) => Boolean(t.phone?.trim())).map(teacherKey)
                          )
                        }
                      >
                        تحديد الكل
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedTeacherKeys([])}>
                        إلغاء التحديد
                      </Button>
                      <Button type="button" size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={() => void loadRecipients()}>
                        تحديث
                      </Button>
                    </div>
                  </div>

                  {filteredTeachers.length === 0 ? (
                    <p className="rounded-md border border-border-subtle bg-surface-muted p-4 text-xs text-fg-muted">
                      لا يوجد مدرسون مطابقون.
                    </p>
                  ) : (
                    <div className="max-h-72 divide-y divide-border-subtle overflow-y-auto rounded-md border border-border-subtle">
                      {filteredTeachers.map((t) => {
                        const key = teacherKey(t);
                        const hasPhone = Boolean(t.phone?.trim());
                        return (
                          <label
                            key={key}
                            className={`flex items-center justify-between gap-3 px-4 py-3 text-sm ${
                              hasPhone ? 'cursor-pointer hover:bg-surface-muted' : 'opacity-60'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                disabled={!hasPhone}
                                checked={selectedTeacherKeys.includes(key)}
                                onChange={() =>
                                  setSelectedTeacherKeys((prev) =>
                                    prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
                                  )
                                }
                                className="h-4 w-4 rounded border-border"
                              />
                              <div>
                                <p className="font-semibold text-fg">{t.name}</p>
                                <p className="text-xs text-fg-muted">
                                  {t.tenant_name}
                                  {hasPhone ? ` · ${t.phone}` : ''}
                                </p>
                              </div>
                            </div>
                            {!hasPhone && <Badge variant="warning" size="sm">لا يوجد رقم جوال</Badge>}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <Input
                  label="رقم الهاتف"
                  value={directPhone}
                  onChange={(e) => setDirectPhone(e.target.value)}
                  placeholder="01012345678 أو 0501234567 أو رقم دولي"
                  helperText="يتم تحويل الأرقام المصرية والسعودية تلقائياً إلى الصيغة الدولية."
                />
              )}

              {renderComposer(teacherMode === 'list' ? 'إرسال للمدرسين المحددين' : 'إرسال الآن')}
            </form>
          </Card>
        </div>
      )}

      <ConfirmDialog
        isOpen={disconnectOpen}
        onClose={() => setDisconnectOpen(false)}
        onConfirm={() => void handleDisconnect()}
        title="فصل حساب WAAPI للمنصة؟"
        description="سيتم حذف مفاتيح الحساب المحفوظة وتعطيل الإرسال المشترك للمؤسسات التي لا تملك مفاتيحها الخاصة."
        confirmText="فصل الحساب"
        isDestructive
        isLoading={busy}
      />
    </div>
  );
}
