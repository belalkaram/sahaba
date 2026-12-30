'use client';

import React, { useEffect, useState } from 'react';
import { Modal } from '../../../components/ui/modal';
import { Skeleton } from '../../../components/ui/skeleton';
import { currencyLabel } from '../../../lib/dialect';
import { formatNumber } from '../../../lib/format';
import { platformApi, type PlatformPaymentItem } from '../../../lib/platform-api';

/** A receipt is private: it is read with the platform session, not by a plain image address. Mount it per payment. */
export function PaymentProofModal({ payment, onClose }: { payment: PlatformPaymentItem; onClose: () => void }) {
  const [file, setFile] = useState<{ url: string; isImage: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const tenantId = payment.tenant.id;

  useEffect(() => {
    let url: string | null = null;
    let closed = false;
    platformApi
      .getPaymentProof(tenantId, payment.id)
      .then((blob) => {
        if (closed) return;
        url = URL.createObjectURL(blob);
        setFile({ url, isImage: blob.type.startsWith('image/') });
      })
      .catch(() => !closed && setFailed(true));
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [tenantId, payment.id]);

  return (
    <Modal isOpen onClose={onClose} size="lg" title="إيصال التحويل" subtitle={payment.student?.user?.name ?? payment.tenant.name}>
      <div className="space-y-4 text-start">
        {failed ? (
          <p role="alert" className="text-sm font-medium text-danger">ما قدرنا نفتح الإيصال. ممكن الملف انحذف من الخادم.</p>
        ) : !file ? (
          <Skeleton className="h-64 w-full" />
        ) : file.isImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.url} alt="إيصال التحويل" className="mx-auto max-h-[60vh] rounded-md object-contain" />
        ) : null}
        <div className="flex items-center justify-between text-sm text-fg-muted">
          <span>المبلغ: {formatNumber(payment.amount)} {currencyLabel(payment.currency)}</span>
          {file && <a href={file.url} target="_blank" rel="noreferrer" className="font-semibold text-primary hover:underline">افتح الملف في صفحة جديدة</a>}
        </div>
      </div>
    </Modal>
  );
}
