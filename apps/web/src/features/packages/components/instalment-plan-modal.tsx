'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Modal } from '../../../components/ui/modal';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Switch } from '../../../components/ui/switch';
import { useToast } from '../../../components/ui/toast';
import { billingApi, type PackageItem, type PackageInstalmentPlanResponse } from '../../../lib/billing-api';
import { formatNumber } from '../../../lib/format';

interface InstalmentPlanModalProps {
  pkg: PackageItem | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * SEG-7 / SEG-9 (ADR-012 §7): configure or remove an instalment plan (2..12 parts + grace days) for a paid package.
 */
export function InstalmentPlanModal({ pkg, onClose, onSaved }: InstalmentPlanModalProps) {
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [planData, setPlanData] = useState<PackageInstalmentPlanResponse | null>(null);
  const [count, setCount] = useState('3');
  const [graceDays, setGraceDays] = useState('7');
  const [isActive, setIsActive] = useState(true);

  useEffect(() => {
    if (!pkg) return;
    setLoading(true);
    billingApi
      .getPackageInstalmentPlan(pkg.id)
      .then((res) => {
        setPlanData(res);
        setCount(String(res.plan?.instalment_count ?? 3));
        setGraceDays(String(res.plan?.grace_days ?? 7));
        setIsActive(res.plan?.is_active ?? true);
      })
      .catch(() => setPlanData(null))
      .finally(() => setLoading(false));
  }, [pkg]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkg) return;
    setSaving(true);
    try {
      await billingApi.upsertPackageInstalmentPlan(pkg.id, {
        instalment_count: Number(count),
        grace_days: Number(graceDays),
        is_active: isActive,
      });
      toast.success('تم حفظ خطة التقسيط للباقة');
      onSaved();
      onClose();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ خطة التقسيط');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!pkg) return;
    setSaving(true);
    try {
      await billingApi.deletePackageInstalmentPlan(pkg.id);
      toast.success('تم إلغاء خطة التقسيط للباقة');
      onSaved();
      onClose();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نلغي خطة التقسيط');
    } finally {
      setSaving(false);
    }
  };

  const numericCount = Math.min(12, Math.max(2, Number(count) || 2));
  const previewPerPart = pkg && pkg.price > 0 ? Math.round((pkg.price / numericCount) * 100) / 100 : 0;

  return (
    <Modal
      isOpen={Boolean(pkg)}
      onClose={() => !saving && onClose()}
      title={`خطة التقسيط: ${pkg?.name ?? ''}`}
      subtitle="حدّد عدد الأقساط وأيام السماح قبل تعليق الوصول تلقائياً."
      size="md"
    >
      {loading ? (
        <div className="h-32 animate-pulse rounded-lg bg-surface-muted" />
      ) : (
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="عدد الأقساط (2 إلى 12) *"
              type="number"
              min="2"
              max="12"
              required
              value={count}
              onChange={(e) => setCount(e.target.value)}
            />
            <Input
              label="أيام السماح بعد الاستحقاق (0 إلى 60)"
              type="number"
              min="0"
              max="60"
              value={graceDays}
              onChange={(e) => setGraceDays(e.target.value)}
            />
          </div>

          <Switch
            checked={isActive}
            onChange={setIsActive}
            label="تفعيل التقسيط للمشتركين الجدد"
            description="إيقاف التفعيل لا يؤثر على الجداول الجارية حالياً."
          />

          {pkg && pkg.price > 0 && (
            <div className="rounded-lg border border-border bg-surface-raised p-3 text-xs text-fg-muted">
              السعر الإجمالي: <span className="font-bold text-fg">{formatNumber(pkg.price)} {pkg.currency}</span> — تقريباً{' '}
              <span className="font-bold text-primary">{formatNumber(previewPerPart)} {pkg.currency}</span> لكل قسط شهري.
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {planData?.plan ? (
              <Button type="button" variant="danger" size="sm" onClick={() => void handleDelete()} disabled={saving} className="inline-flex items-center gap-1">
                <Trash2 size={14} aria-hidden /> إزالة التقسيط
              </Button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <Button type="button" variant="ghost" onClick={onClose} disabled={saving}>
                إلغاء
              </Button>
              <Button type="submit" variant="primary" isLoading={saving}>
                حفظ الخطة
              </Button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
}
