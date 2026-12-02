'use client';

/**
 * ADR-003 (tenant side) — invite one of this organization's own users to the global identity, and revoke.
 * Shows only this organization's links (decision 3). Hidden while the platform keeps the feature closed.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { useToast } from '../../../components/ui/toast';
import { ApiError } from '../../../lib/api-client';
import { publicApi } from '../../../lib/public-api';
import { identityApi, type TenantIdentityLink } from '../../../lib/identity-api';
import { useCan } from '../../../hooks/useCan';

const STATUS = { invited: { label: 'دعوة بانتظار القبول', variant: 'warning' }, active: { label: 'مربوط', variant: 'success' }, revoked: { label: 'ملغي', variant: 'neutral' } } as const;

export function IdentityLinkPanel({ userId }: { userId: string }) {
  const toast = useToast();
  const canManage = useCan('users.update');
  const [enabled, setEnabled] = useState(false);
  const [link, setLink] = useState<TenantIdentityLink | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const links = await identityApi.tenantLinks(userId);
    setLink(links.find((l) => l.status !== 'revoked') ?? null);
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    publicApi
      .getConfig()
      .then(async (config) => {
        if (cancelled || !config.identity_enabled) return;
        setEnabled(true);
        await load();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [load]);

  if (!enabled || !canManage) return null;

  const act = async (fn: () => Promise<void>, failure: string) => {
    setBusy(true);
    try {
      await fn();
      await load();
    } catch (err) {
      toast.danger(failure, err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3 p-5">
      <h3 className="text-base font-bold text-fg">الدخول الموحّد برقم الجوال</h3>
      <p className="text-sm text-fg-muted">
        يخلّي صاحب الحساب يدخل مؤسساته كلها برقم جواله وكود واتساب. الدعوة بتتبعت لرقم الجوال المسجّل هنا، وهو اللي يقبلها. مؤسستك بتشوف ربطها هي بس.
      </p>
      {link ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Badge variant={STATUS[link.status].variant}>{STATUS[link.status].label}</Badge>
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => identityApi.revoke(link.id), 'ما قدرنا نلغي الربط')}>
            إلغاء الربط
          </Button>
        </div>
      ) : (
        <Button size="sm" disabled={busy} onClick={() => void act(() => identityApi.invite(userId), 'ما قدرنا نبعت الدعوة')}>
          دعوة للدخول الموحّد
        </Button>
      )}
    </Card>
  );
}
