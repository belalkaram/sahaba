'use client';

import { useCan } from '../../../hooks/useCan';
import { Can } from '../../../components/guards/Can';
import React from 'react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { EmptyState } from '../../../components/ui/empty-state';
import { SkeletonTable } from '../../../components/ui/skeleton';
import { CredentialItem } from '../../../lib/credentials-api';
import { SmartphoneIcon, ShieldIcon } from '../../../components/icons';

import { KeyRound } from 'lucide-react';
import { formatDate } from '../../../lib/format';
export interface CredentialsTableProps {
  credentials: CredentialItem[];
  loading: boolean;
  onOpenIssueModal: () => void;
  onReplaceDevice: (cred: CredentialItem) => void;
  onRevoke: (cred: CredentialItem) => void;
  onCopyCode: (code: string) => void;
}

export const CredentialsTable: React.FC<CredentialsTableProps> = ({
  credentials,
  loading,
  onOpenIssueModal,
  onReplaceDevice,
  onRevoke,
  onCopyCode,
}) => {
  const canCreate = useCan('credentials.create');
  if (loading) {
    return <SkeletonTable rows={3} cols={4} />;
  }

  if (credentials.length === 0) {
    return (
      <EmptyState
        title="للحين ما طلع كود لهذا الطالب"
        description="هذا الطالب ما عنده كود دخول للحين. تقدر تطلّع له واحد الحين."
        action={canCreate ? { label: 'طلّع كود الحين', onClick: onOpenIssueModal } : undefined}
        icon={<KeyRound size={20} strokeWidth={1.75} aria-hidden />}
      />
    );
  }

  return (
    <div className="space-y-4">
      {credentials.map((cred) => {
        const isBindingActive = Boolean(cred.device_binding);
        const deviceName = cred.device_binding?.device_name || 'جهاز مو معروف';
        const fingerprint = cred.device_binding?.device_fingerprint || 'مو متوفر';

        return (
          <div
            key={cred.id}
            className={`rounded-2xl border p-5 transition-all ${
              cred.status === 'active'
                ? 'border-border bg-surface'
                : 'border-border-subtle bg-surface-sunken opacity-75'
            }`}
          >
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              {/* Left: Credential Details */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-base font-bold text-primary-subtle-fg bg-primary-subtle px-3.5 py-1.5 rounded-md border border-primary/20 tracking-wider">
                    {cred.credential_code}
                  </span>
                  <button
                    onClick={() => onCopyCode(cred.credential_code)}
                    className="text-xs text-fg-muted hover:text-fg px-2.5 py-1 rounded-xs bg-surface-raised border border-border transition-colors"
                  >
                    انسخ الكود
                  </button>
                  <Badge
                    variant={
                      cred.status === 'active'
                        ? 'success'
                        : cred.status === 'revoked'
                        ? 'danger'
                        : 'warning'
                    }
                  >
                    {cred.status === 'active'
                      ? 'نشط ومربوط'
                      : cred.status === 'revoked'
                      ? 'موقوف'
                      : 'معلق'}
                  </Badge>
                </div>

                {/* Device Binding Info Box */}
                <div className="flex flex-wrap items-center gap-4 text-xs text-fg-muted">
                  <div className="flex items-center gap-1.5 bg-surface-raised border border-border px-3 py-1.5 rounded-sm">
                    <SmartphoneIcon size={16} className="text-primary" />
                    <span>الجهاز المربوط:</span>
                    <span className="font-semibold text-fg">
                      {isBindingActive ? deviceName : 'ينتظر أول دخول'}
                    </span>
                  </div>

                  {isBindingActive && (
                    <div className="flex items-center gap-1.5 bg-surface-raised border border-border px-3 py-1.5 rounded-sm font-mono text-xs text-fg-muted">
                      <ShieldIcon size={14} className="text-primary" />
                      <span>البصمة: {fingerprint.slice(0, 16)}...</span>
                    </div>
                  )}

                  {cred.issued_at && (
                    <span className="text-xs text-fg-subtle">
                      طلع في: {formatDate(cred.issued_at)}
                    </span>
                  )}
                </div>

                {/* Revocation reason if revoked */}
                {cred.status === 'revoked' && cred.revocation_reason && (
                  <p className="text-xs text-danger bg-danger-subtle px-3 py-1 rounded-sm border border-danger/20 inline-block">
                    سبب الإيقاف: {cred.revocation_reason}
                  </p>
                )}
              </div>

              {/* Right: Actions */}
              {cred.status === 'active' && (
                <div className="flex items-center gap-2">
                  <Can permission="credentials.manage_devices"><Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onReplaceDevice(cred)}
                  >
                    غيّر الجهاز
                  </Button></Can>
                  <Can permission="credentials.revoke"><Button
                    variant="danger"
                    size="sm"
                    onClick={() => onRevoke(cred)}
                  >
                    وقّف الكود
                  </Button></Can>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};

