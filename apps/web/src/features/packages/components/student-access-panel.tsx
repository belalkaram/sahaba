'use client';

/**
 * F3 / G-3 — a student's subscriptions and entitlements, with manual grant / revoke.
 *
 * Shared by /admin/users/[id] and the staff student profile /teacher/students/[id], so finance
 * (staff experience, entitlements.grant/revoke) can use the permissions it already holds.
 * Buttons follow the permissions; the API enforces them.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Modal } from '../../../components/ui/modal';
import { DatePicker } from '../../../components/ui/date-picker';
import { CreditCardIcon } from '../../../components/icons';
import { billingApi, type EntitlementItem, type SubscriptionItem } from '../../../lib/billing-api';
import { formatDate } from '../../../lib/format';
import { useCan } from '../../../hooks/useCan';

export function StudentAccessPanel({ studentId }: { studentId: string }) {
  const canGrant = useCan('entitlements.grant');
  const canRevoke = useCan('entitlements.revoke');

  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [entitlements, setEntitlements] = useState<EntitlementItem[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [isGrantModalOpen, setIsGrantModalOpen] = useState(false);
  const [grantForm, setGrantForm] = useState({ entitlement_key: '', expires_at: '', reason: '' });
  const [revokeTarget, setRevokeTarget] = useState<EntitlementItem | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setLoadFailed(false);
      const [subs, ents] = await Promise.all([
        billingApi.getStudentSubscriptions(studentId),
        billingApi.getStudentEntitlements(studentId),
      ]);
      setSubscriptions(subs);
      setEntitlements(ents);
    } catch {
      setLoadFailed(true);
    }
  }, [studentId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantForm.entitlement_key || !grantForm.reason) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await billingApi.grantEntitlement(studentId, {
        entitlement_key: grantForm.entitlement_key.trim(),
        expires_at: grantForm.expires_at ? new Date(grantForm.expires_at).toISOString() : null,
        reason: grantForm.reason.trim(),
      });
      setIsGrantModalOpen(false);
      setGrantForm({ entitlement_key: '', expires_at: '', reason: '' });
      await load();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'ما قدرنا نعطي الصلاحية');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget || !revokeReason.trim()) return;
    try {
      setIsSubmitting(true);
      setActionError(null);
      await billingApi.revokeEntitlement(revokeTarget.id, revokeReason.trim());
      setRevokeTarget(null);
      setRevokeReason('');
      await load();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'ما قدرنا نلغي الصلاحية');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className="p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
        <div>
          <h2 className="text-sm font-bold text-fg flex items-center gap-2">
            <CreditCardIcon size={16} className="text-turquoise" />
            الاشتراكات والوصول
          </h2>
          <p className="text-xs text-secondary mt-0.5">
            باقاته المفعّلة، ووش يقدر يدخل من مقررات، وكل منح أو إلغاء يتسجّل.
          </p>
        </div>
        {canGrant && (
          <Button variant="primary" size="sm" onClick={() => { setActionError(null); setIsGrantModalOpen(true); }}>
            + أعطه صلاحية يدوي
          </Button>
        )}
      </div>

      {loadFailed && (
        <p role="alert" className="text-sm text-danger">
          ما قدرنا نحمّل اشتراكاته.{' '}
          <button type="button" onClick={load} className="underline font-semibold">جرّب مرة ثانية</button>
        </p>
      )}
      {actionError && !isGrantModalOpen && !revokeTarget && (
        <p role="alert" className="text-sm text-danger">{actionError}</p>
      )}

      <div className="space-y-2">
        <div className="text-xs font-bold text-fg">الباقات السارية:</div>
        {subscriptions.length === 0 ? (
          <p className="text-xs text-secondary py-2">ما عنده باقات مفعّلة.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {subscriptions.map((sub) => (
              <div key={sub.id} className="p-3 rounded-md bg-background border border-border text-xs space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-fg">{sub.package?.name || 'باقة دراسية'}</span>
                  <Badge variant={sub.status === 'active' ? 'success' : 'neutral'}>
                    {sub.status === 'active' ? 'نشط' : sub.status}
                  </Badge>
                </div>
                <div className="text-xs text-secondary flex justify-between">
                  <span>البدء: {sub.starts_at ? formatDate(sub.starts_at) : 'فوري'}</span>
                  <span>الانتهاء: {sub.ends_at ? formatDate(sub.ends_at) : 'غير محدد'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2 pt-2 border-t border-border">
        <div className="text-xs font-bold text-fg">صلاحيات فردية:</div>
        {entitlements.length === 0 ? (
          <p className="text-xs text-secondary py-2">ما عنده صلاحيات فردية.</p>
        ) : (
          <div tabIndex={0} className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="bg-card/60 border-b border-border text-secondary">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">مفتاح الصلاحية</th>
                  <th className="py-2.5 px-3 font-semibold">سبب المنح</th>
                  <th className="py-2.5 px-3 font-semibold">تاريخ الانتهاء</th>
                  {canRevoke && <th className="py-2.5 px-3 font-semibold text-center">إجراء</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {entitlements.map((ent) => (
                  <tr key={ent.id} className="hover:bg-card/40">
                    <td className="py-2.5 px-3 font-mono text-turquoise font-semibold">{ent.entitlement_key}</td>
                    <td className="py-2.5 px-3 text-secondary text-sm">{ent.reason || 'تفعّلت من باقة'}</td>
                    <td className="py-2.5 px-3 text-secondary font-mono text-sm">
                      {ent.expires_at ? formatDate(ent.expires_at) : 'دائم'}
                    </td>
                    {canRevoke && (
                      <td className="py-2.5 px-3 text-center">
                        <button
                          onClick={() => { setActionError(null); setRevokeTarget(ent); setRevokeReason(''); }}
                          className="text-danger hover:text-danger text-xs font-medium"
                        >
                          ألغِ الصلاحية
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={isGrantModalOpen}
        onClose={() => { if (!isSubmitting) setIsGrantModalOpen(false); }}
        title="أعطِ الطالب صلاحية يدوي"
        subtitle="السبب واسم اللي أعطاها ينسجّلون في سجل التدقيق."
        size="md"
      >
        <form onSubmit={handleGrant} className="space-y-4 py-2 text-xs">
          <div>
            <label className="text-fg font-medium mb-1 block">الصلاحية *</label>
            <Input
              required
              placeholder="مثلاً: ONLINE_ACCESS أو all_courses أو course:UUID"
              value={grantForm.entitlement_key}
              onChange={(e) => setGrantForm({ ...grantForm, entitlement_key: e.target.value })}
            />
            <div className="flex gap-2 mt-1.5">
              {['ONLINE_ACCESS', 'all_courses'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setGrantForm({ ...grantForm, entitlement_key: preset })}
                  className="px-2 py-0.5 rounded-xs text-xs bg-card border border-border text-secondary hover:text-fg"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-fg font-medium mb-1 block">تاريخ انتهاء الصلاحية (اختياري)</label>
            <DatePicker
              value={grantForm.expires_at}
              onChange={(e) => setGrantForm({ ...grantForm, expires_at: e.target.value })}
            />
          </div>
          <div>
            <label className="text-fg font-medium mb-1 block">السبب (لازم للسجل) *</label>
            <Input
              required
              placeholder="مثلاً: منحة للمتفوقين / تعويض عن عطل / دفع يدوي"
              value={grantForm.reason}
              onChange={(e) => setGrantForm({ ...grantForm, reason: e.target.value })}
            />
          </div>
          {actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}
          <div className="pt-3 border-t border-border flex items-center justify-end gap-3">
            <Button variant="secondary" type="button" onClick={() => setIsGrantModalOpen(false)} disabled={isSubmitting}>
              إلغاء
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting} isLoading={isSubmitting}>
              أكّد وأعطه الصلاحية
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(revokeTarget)}
        onClose={() => { if (!isSubmitting) setRevokeTarget(null); }}
        title="إلغاء صلاحية"
        subtitle="الطالب بينقطع وصوله على طول، والسبب ينسجّل في سجل التدقيق."
        size="sm"
      >
        <form onSubmit={handleRevoke} className="space-y-4 py-2 text-xs">
          <p className="text-secondary">
            متأكد تبي تلغي صلاحية{' '}
            <span className="font-mono text-turquoise font-bold">{revokeTarget?.entitlement_key}</span>؟
          </p>
          <div>
            <label className="text-fg font-medium mb-1 block">سبب الإلغاء (لازم) *</label>
            <Input
              required
              placeholder="مثلاً: خلصت المنحة / ولي الأمر طلب الإلغاء"
              value={revokeReason}
              onChange={(e) => setRevokeReason(e.target.value)}
            />
          </div>
          {actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}
          <div className="pt-3 border-t border-border flex items-center justify-end gap-3">
            <Button variant="secondary" type="button" onClick={() => setRevokeTarget(null)} disabled={isSubmitting}>
              رجوع
            </Button>
            <Button variant="danger" type="submit" disabled={isSubmitting} isLoading={isSubmitting}>
              أكّد الإلغاء
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
