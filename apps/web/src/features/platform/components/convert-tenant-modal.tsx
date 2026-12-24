'use client';

import React, { useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Modal } from '../../../components/ui/modal';
import { Select } from '../../../components/ui/select';
import { useToast } from '../../../components/ui/toast';
import { getErrorMessage } from '../../../lib/error-message';
import { platformApi } from '../../../lib/platform-api';
import type { Tenant } from '../../../types';

const KINDS = [
  { value: 'center', label: 'مركز تعليمي / سنتر' },
  { value: 'academy', label: 'أكاديمية' },
  { value: 'school', label: 'مدرسة' },
  { value: 'institute', label: 'معهد' },
];

/** OD-23: turns an independent teacher's account into an organization, keeping its data. */
export function ConvertTenantModal({ tenant, onClose, onConverted }: { tenant: Tenant; onClose: () => void; onConverted: (tenant: Tenant) => void }) {
  const toast = useToast();
  const [kind, setKind] = useState('center');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const convert = async () => {
    setBusy(true);
    setError(null);
    try {
      const updated = await platformApi.convertToOrganization(tenant.id, kind);
      toast.success('تمت الترقية', `«${tenant.name}» صار حساب مؤسسة.`);
      onConverted(updated);
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نرقّي الحساب'));
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={() => !busy && onClose()}
      title={`ترقية «${tenant.name}» لمؤسسة`}
      size="md"
      footer={
        <div className="flex w-full justify-end gap-2.5">
          <Button variant="ghost" onClick={onClose} disabled={busy}>إلغاء</Button>
          <Button onClick={() => void convert()} isLoading={busy}>رقّي الحساب</Button>
        </div>
      }
    >
      <div className="space-y-4 text-start">
        <p className="text-sm text-fg-muted">
          تنضاف أدوار المؤسسة مثل مدير المركز ومدير الفرع، والبيانات الحالية تبقى كما هي. ما فيه رجوع لحساب معلم مستقل من هنا.
        </p>
        <Select label="نوع المؤسسة" value={kind} onValueChange={setKind} options={KINDS} />
        {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
      </div>
    </Modal>
  );
}
