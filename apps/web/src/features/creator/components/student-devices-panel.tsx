'use client';

import { Can } from '../../../components/guards/Can';
import React, { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Smartphone } from 'lucide-react';
import { Card } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import { useToast } from '../../../components/ui/toast';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { formatDateTime, formatNumber } from '../../../lib/format';
import { creatorApi, type LearnerDeviceItem } from '../api';

/**
 * SEG-4 / SEG-9: inspect & reset a learner's bound devices (content_creator tenants).
 */
export function StudentDevicesPanel({ studentId }: { studentId: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [devices, setDevices] = useState<LearnerDeviceItem[]>([]);
  const [limit, setLimit] = useState<number>(2);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await creatorApi.getStudentDevices(studentId);
      setDevices(res.devices);
      setLimit(res.limit);
    } catch {
      setDevices([]);
    } finally {
      setLoading(false);
    }
  }, [studentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReset = async () => {
    const ok = await confirm({
      title: 'إعادة تعيين أجهزة المشترك',
      description: 'سيتم فك ارتباط كل الأجهزة المسجّلة لهذا المشترك ليتمكن من الدخول من جهاز جديد. متأكد؟',
      confirmText: 'إعادة التعيين',
    });
    if (!ok) return;
    setResetting(true);
    try {
      await creatorApi.resetStudentDevices(studentId);
      toast.success('تمت إعادة تعيين الأجهزة بنجاح');
      await load();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نعيد تعيين الأجهزة');
    } finally {
      setResetting(false);
    }
  };

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Smartphone size={18} className="text-primary" aria-hidden />
          <h3 className="text-sm font-bold text-fg">الأجهزة المسجّلة</h3>
          <Badge variant="neutral" size="sm">
            {formatNumber(devices.length)} / {formatNumber(limit)}
          </Badge>
        </div>
        <Can permission="students.update"><Button
          size="sm"
          variant="outline"
          onClick={() => void handleReset()}
          disabled={resetting || devices.length === 0}
          isLoading={resetting}
          className="inline-flex items-center gap-1.5"
        >
          <RotateCcw size={14} aria-hidden /> إعادة تعيين الأجهزة
        </Button></Can>
      </div>

      {loading ? (
        <p className="text-xs text-fg-muted">جاري تحميل الأجهزة…</p>
      ) : devices.length === 0 ? (
        <p className="text-xs text-fg-muted">لا توجد أجهزة مسجّلة لهذا المشترك بعد.</p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {devices.map((d) => (
            <li key={d.id} className="py-2.5 text-xs space-y-0.5">
              <p className="font-medium text-fg break-all">{d.user_agent || 'متصفح غير محدد'}</p>
              <p className="text-fg-muted">
                أول دخول: {formatDateTime(d.first_seen_at)} · آخر نشاط: {formatDateTime(d.last_seen_at)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
