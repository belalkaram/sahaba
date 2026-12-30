'use client';

import React, { useState } from 'react';
import { Eraser, Trash2 } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { useToast } from '../../../components/ui/toast';
import { getErrorMessage } from '../../../lib/error-message';
import { formatNumber } from '../../../lib/format';
import type { Tenant } from '../../../types';
import { ConfirmationCancelled } from '../access/use-confirmed';
import { tenantControlApi, type TenantOverview } from './api';

const COUNT_LABELS: Array<[keyof TenantOverview['counts'], string]> = [
  ['students', 'الطلاب'], ['staff', 'الموظفون والمعلمون'], ['parents', 'أولياء الأمور'], ['courses', 'المواد'], ['payments', 'طلبات الدفع'],
];

/** Emptying an account, or deleting it. The code typed here is checked again by the API. */
export function TenantRemovalPanel({ tenant, counts, hasOwner, run, onBusy, onWiped, onDeleted }: {
  tenant: Tenant;
  counts: TenantOverview['counts'];
  hasOwner: boolean;
  run: <T>(request: () => Promise<T>) => Promise<T>;
  onBusy: (busy: boolean) => void;
  onWiped: () => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const [typed, setTyped] = useState('');
  const [working, setWorking] = useState<'wipe' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim() === tenant.slug && working === null;

  const start = async (kind: 'wipe' | 'delete') => {
    setWorking(kind);
    onBusy(true);
    setError(null);
    try {
      if (kind === 'wipe') {
        const result = await run(() => tenantControlApi.wipeData(tenant.id, typed.trim()));
        toast.success(`انمسحت بيانات «${tenant.name}»`, result.files_deleted ? 'المؤسسة فاضية الآن، والمالك يدخل بنفس بياناته.' : 'بعض الملفات المرفوعة ما انحذفت من الخادم، والباقي انمسح.');
        setTyped('');
        onWiped();
      } else {
        const result = await run(() => tenantControlApi.remove(tenant.id, typed.trim()));
        toast.success(`انحذفت «${tenant.name}» نهائياً`, result.drive_folders_left > 0 ? 'فيديوهاتها باقية في Google Drive. احذف مجلدها من هناك.' : result.files_deleted ? undefined : 'بعض الملفات المرفوعة ما انحذفت من الخادم.');
        onDeleted();
      }
    } catch (err) {
      if (!(err instanceof ConfirmationCancelled)) setError(getErrorMessage(err, 'ما اكتملت العملية'));
    } finally {
      setWorking(null);
      onBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 rounded-md border border-border bg-surface-sunken px-4 py-3 text-sm sm:grid-cols-5">
        {COUNT_LABELS.map(([key, label]) => (
          <div key={key}>
            <dt className="text-xs text-fg-muted">{label}</dt>
            <dd className="font-bold text-fg">{formatNumber(counts[key])}</dd>
          </div>
        ))}
      </dl>

      <Input label={`اكتب كود الحساب للتأكيد: ${tenant.slug}`} dir="ltr" autoComplete="off" value={typed} disabled={working !== null} onChange={(e) => setTyped(e.target.value)}
        helperText="العمليتان نهائيتان وما فيه رجوع عنهم." />
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}

      <section className="space-y-3 rounded-md border border-warning/40 px-4 py-4">
        <h3 className="font-bold text-fg">مسح البيانات فقط</h3>
        <p className="text-sm text-fg-muted">
          ينمسح الطلاب والمعلمون والمواد والاختبارات والمدفوعات وملفات المؤسسة وربط Google. تبقى المؤسسة باسمها وكودها وشعارها وخطتها وفواتيرها، ويبقى المالك ببيانات دخوله.
        </p>
        {!hasOwner && <p className="text-sm text-warning-subtle-fg">ما فيه مالك لهذه المؤسسة. أضف واحد من «حسابات الدخول» بعد المسح.</p>}
        <Button variant="secondary" icon={<Eraser size={16} aria-hidden />} disabled={!ready} isLoading={working === 'wipe'} onClick={() => void start('wipe')}>امسح البيانات</Button>
      </section>

      <section className="space-y-3 rounded-md border border-danger/40 px-4 py-4">
        <h3 className="font-bold text-danger">حذف المؤسسة كاملة</h3>
        <p className="text-sm text-fg-muted">
          تنحذف المؤسسة وكل بياناتها وملفاتها وخطتها وفواتيرها، وكودها يصير متاح لغيرها. يبقى بس سجل التدقيق. الفيديوهات المرفوعة على Google Drive ما تنحذف من هنا.
        </p>
        <Button variant="danger" icon={<Trash2 size={16} aria-hidden />} disabled={!ready} isLoading={working === 'delete'} onClick={() => void start('delete')}>احذف المؤسسة نهائياً</Button>
      </section>
    </div>
  );
}
