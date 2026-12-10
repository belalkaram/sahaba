'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PageHeader } from '../../../components/ui/page-header';
import { Card, CardHeader } from '../../../components/ui/card';
import { Switch } from '../../../components/ui/switch';
import { Input } from '../../../components/ui/input';
import { Button } from '../../../components/ui/button';
import { ErrorState } from '../../../components/ui/error-state';
import { Skeleton } from '../../../components/ui/skeleton';
import { apiClient } from '../../../lib/api-client';
import { normalizeDigits } from '../../../lib/format';
import { useAuth } from '../../../context/auth-context';
import { LearnerDeviceLimitCard } from '../../../features/creator/components/learner-device-limit-card';

interface AcademicSettings {
  notify_parents_on_absence: boolean;
  at_risk_attendance_below: number;
  at_risk_score_below: number;
  /** OD-35: minimum attendance % to sit exams; null = no rule. */
  min_attendance_for_exams: number | string | null;
}

/** R8 — tenant notification and at-risk settings. */
export default function AcademicSettingsPage() {
  const { tenant } = useAuth();
  // ADR-012: none of the school rules below (absence alerts, attendance gate, at-risk) exist for a creator.
  const creator = tenant?.type === 'content_creator';
  const [settings, setSettings] = useState<AcademicSettings | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const requireAttendance = settings !== null && settings.min_attendance_for_exams !== null;

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const res = await apiClient.get<AcademicSettings>('/tenant/academic-settings');
      setSettings(res.data);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!creator) load();
  }, [load, creator]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setMessage(null);
    try {
      const res = await apiClient.put<AcademicSettings>('/tenant/academic-settings', {
        ...settings,
        at_risk_attendance_below: Number(settings.at_risk_attendance_below),
        at_risk_score_below: Number(settings.at_risk_score_below),
        min_attendance_for_exams: requireAttendance ? Number(normalizeDigits(String(settings.min_attendance_for_exams ?? ''))) : null,
      });
      setSettings(res.data);
      setMessage({ ok: true, text: 'انحفظت الإعدادات.' });
    } catch {
      setMessage({ ok: false, text: 'ما قدرنا نحفظ. تأكد إن القيم بين ٠ و١٠٠.' });
    } finally {
      setSaving(false);
    }
  };

  if (creator) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="حد الأجهزة والإعدادات"
          description="كم جهاز يقدر المشترك يدخل منه، وهل تقدّم اختبارات وواجبات مع محتواك."
          breadcrumbs={[{ label: 'لوحة صانع المحتوى', href: '/admin' }, { label: 'حد الأجهزة والإعدادات' }]}
        />
        <LearnerDeviceLimitCard />
      </div>
    );
  }

  if (failed) return <ErrorState onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="الإعدادات الأكاديمية"
        description="تنبيهات أولياء الأمور، ونسبة الحضور المطلوبة للاختبارات، ومتى نعتبر الطالب معرّض للتعثر."
        breadcrumbs={[{ label: 'لوحة المؤسسة', href: '/admin' }, { label: 'الإعدادات الأكاديمية' }]}
      />
      {!settings ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <form onSubmit={save} className="space-y-6">
          <Card>
            <CardHeader title="إشعارات الغياب" />
            <Switch
              checked={settings.notify_parents_on_absence}
              onChange={(v) => setSettings({ ...settings, notify_parents_on_absence: v })}
              label="نبّه ولي الأمر إذا غاب الطالب"
            />
          </Card>
          <Card>
            <CardHeader
              title="نسبة الحضور لدخول الاختبارات"
              description="اختياري. إذا فعّلته، الطالب ما يقدر يبدأ أي اختبار لو نسبة حضوره أقل من الحد. واللي ما انسجّل له حضور للحين ما ينمنع."
            />
            <div className="space-y-4">
              <Switch
                checked={requireAttendance}
                onChange={(v) => setSettings({ ...settings, min_attendance_for_exams: v ? '' : null })}
                label="اطلب حد أدنى للحضور"
              />
              {requireAttendance && (
                <Input
                  label="الحد الأدنى لنسبة الحضور (٪)"
                  inputMode="decimal"
                  value={String(settings.min_attendance_for_exams ?? '')}
                  onChange={(e) => setSettings({ ...settings, min_attendance_for_exams: e.target.value })}
                  helperText="من ١ إلى ١٠٠، ويشوفه الطلاب وأولياء الأمور."
                />
              )}
            </div>
          </Card>
          <Card>
            <CardHeader title="الطلاب المعرّضون للتعثر" description="الطالب يطلع في القائمة إذا نزل عن أي حد منهم. واللي ما له بيانات ما ينحسب." />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="نسبة الحضور أقل من (٪)"
                inputMode="decimal"
                value={String(settings.at_risk_attendance_below)}
                onChange={(e) => setSettings({ ...settings, at_risk_attendance_below: e.target.value as unknown as number })}
              />
              <Input
                label="المعدل العام أقل من (٪)"
                inputMode="decimal"
                value={String(settings.at_risk_score_below)}
                onChange={(e) => setSettings({ ...settings, at_risk_score_below: e.target.value as unknown as number })}
              />
            </div>
          </Card>
          {message && (
            <p role="status" className={message.ok ? 'text-sm text-success' : 'text-sm text-danger'}>
              {message.text}
            </p>
          )}
          <Button type="submit" isLoading={saving}>
            احفظ الإعدادات
          </Button>
        </form>
      )}
    </div>
  );
}
