'use client';

import React, { useEffect, useState } from 'react';
import { Smartphone } from 'lucide-react';
import { Card, CardHeader } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Select } from '../../../components/ui/select';
import { Skeleton } from '../../../components/ui/skeleton';
import { useToast } from '../../../components/ui/toast';
import { Switch } from '../../../components/ui/switch';
import { useAuth } from '../../../context/auth-context';
import { creatorApi, type LearnerAccessSettings } from '../api';

/**
 * SEG-4 / SEG-9 (ADR-012 §4): lets a content_creator choose how many devices (1..5)
 * each learner may sign in from.
 */
export function LearnerDeviceLimitCard() {
  const toast = useToast();
  const { refreshSession } = useAuth();
  const [togglingAssessments, setTogglingAssessments] = useState(false);
  const [settings, setSettings] = useState<LearnerAccessSettings | null>(null);
  const [limit, setLimit] = useState<number>(2);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    creatorApi
      .getLearnerAccess()
      .then((res) => {
        setSettings(res);
        setLimit(res.device_limit);
      })
      .catch(() => setSettings(null))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await creatorApi.updateLearnerAccess({ device_limit: limit });
      setSettings(updated);
      setLimit(updated.device_limit);
      toast.success('تم تحديث حد الأجهزة للمشتركين');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ حد الأجهزة');
    } finally {
      setSaving(false);
    }
  };

  const handleAssessments = async (enabled: boolean) => {
    setTogglingAssessments(true);
    try {
      const updated = await creatorApi.updateLearnerAccess({ assessments_enabled: enabled });
      setSettings(updated);
      // The sidebar follows the modules in the session, so refresh it.
      await refreshSession();
      toast.success(enabled ? 'فعّلنا الاختبارات والواجبات' : 'قفلنا الاختبارات والواجبات');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نغيّر الاختبارات والواجبات');
    } finally {
      setTogglingAssessments(false);
    }
  };

  if (loading) return <Skeleton className="h-32 w-full" />;
  if (!settings) return null;

  const options = Array.from({ length: settings.max - settings.min + 1 }, (_, i) => {
    const v = settings.min + i;
    return { value: String(v), label: v === 1 ? 'جهاز واحد فقط' : `${v} أجهزة` };
  });

  return (
    <>
    <Card className="p-5 space-y-4">
      <CardHeader
        title="الاختبارات والواجبات"
        description="اختياري. لو محتواك فيديوهات وملفات بس، خلّها مقفولة. وإذا فعّلتها يظهر لك ولمشتركينك الاختبارات والواجبات والتصحيح."
      />
      <Switch
        checked={settings.assessments_enabled}
        onChange={handleAssessments}
        disabled={togglingAssessments}
        label="قدّم اختبارات وواجبات مع المحتوى"
      />
    </Card>
    <Card className="p-5 space-y-4">
      <CardHeader
        title="حد أجهزة المشتركين"
        description="عدد الأجهزة المسموح لكل مشترك بتسجيل الدخول منها بحسابه. يمكنك إعادة تعيين أجهزة أي مشترك من ملفه."
      />
      <form onSubmit={handleSave} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="w-full sm:max-w-xs">
          <Select
            label="الحد الأقصى للأجهزة"
            options={options}
            value={String(limit)}
            onChange={(e) => setLimit(Number(e.target.value))}
          />
        </div>
        <Button type="submit" variant="primary" isLoading={saving} className="inline-flex items-center gap-1.5">
          <Smartphone size={16} aria-hidden /> حفظ الحد
        </Button>
      </form>
    </Card>
    </>
  );
}
