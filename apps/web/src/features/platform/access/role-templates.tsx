'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { DataState } from '../../../components/ui/data-state';
import { Modal } from '../../../components/ui/modal';
import { Select } from '../../../components/ui/select';
import { Textarea } from '../../../components/ui/textarea';
import { useToast } from '../../../components/ui/toast';
import { getErrorMessage } from '../../../lib/error-message';
import { formatNumber } from '../../../lib/format';
import { PermissionMatrix } from '../../access/components/permission-matrix';
import { exceptionsBetween, pendingCount, type Grants } from '../../access/lib/matrix';
import type { PermissionItem } from '../../roles/lib/role-permissions';
import { accessPolicyApi, type Registry, type RoleTemplate } from './api';
import { ConfirmationCancelled } from './use-confirmed';

const LEARNERS = ['student', 'parent'];

/** The built-in roles of every new and existing tenant, per account type. */
export function RoleTemplates({ registry, canEdit, run }: { registry: Registry; canEdit: boolean; run: <T>(request: () => Promise<T>) => Promise<T> }) {
  const toast = useToast();
  const [type, setType] = useState('*');
  const [roles, setRoles] = useState<RoleTemplate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [draft, setDraft] = useState<{ permissions: Grants; hidden: string[] } | null>(null);
  const [review, setReview] = useState<{ reset: boolean } | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setRoles(null);
    setDraft(null);
    try {
      setRoles(await accessPolicyApi.roles(type));
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نحمّل الأدوار'));
    }
  }, [type]);
  useEffect(() => void load(), [load]);

  const catalog: PermissionItem[] = registry.permissions.map(({ scopes, ...p }) => ({ ...p, allowed_scopes: scopes }));
  const role = roles?.find((r) => r.name === name);
  const value = draft ?? (role && { permissions: role.permissions, hidden: role.hidden_pages });
  const pending = draft ? pendingCount(draft.permissions) : 0;
  const differences = role && draft ? Object.entries(exceptionsBetween(role.permissions, draft.permissions)) : [];
  const labelOf = (permission: string) => registry.permissions.find((p) => p.name === permission)?.label ?? permission;

  const save = async () => {
    if (!role || !review) return;
    setSaving(true);
    try {
      const body = { tenant_type: type, version: role.version, reason: reason.trim() };
      const { tenants } = await run(() => accessPolicyApi.saveRole(role.name, review.reset ? { ...body, reset: true } : { ...body, permissions: draft!.permissions, hidden_pages: draft!.hidden }));
      toast.success('انحفظ القالب', `بيتطبق الحين على ${formatNumber(tenants)} مؤسسة في الخلفية.`);
      setReview(null);
      await load();
    } catch (err) {
      if (!(err instanceof ConfirmationCancelled)) toast.fromError(err, 'ما قدرنا نحفظ القالب');
    } finally {
      setSaving(false);
    }
  };

  if (error) return <DataState state="error" message={error} onRetry={() => void load()} />;

  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-muted">تعديل القالب يغيّر الدور الأساسي عند كل المؤسسات من هذا النوع. الأدوار اللي سوتها المؤسسة بنفسها ما تتأثر.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Select label="نوع الحساب" value={type} onValueChange={setType} options={[{ value: '*', label: 'كل الأنواع' }, ...registry.types.map((t) => ({ value: t.key, label: t.label }))]} />
        <Select
          label="الدور"
          placeholder="اختار الدور"
          value={name}
          onValueChange={(v) => { setName(v); setDraft(null); }}
          options={(roles ?? []).map((r) => ({ value: r.name, label: r.customized ? `${r.label} (معدّل)` : r.label }))}
        />
      </div>
      {!roles && <DataState state="loading" />}
      {role && value && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {role.customized ? <Badge variant="accent">معدّل عن الأصل</Badge> : <Badge>على الإعداد الأصلي</Badge>}
            <span className="text-sm text-fg-muted">موجود عند {formatNumber(role.tenants)} مؤسسة</span>
            {role.customized && canEdit && <Button variant="secondary" size="sm" className="ms-auto" onClick={() => { setReason(''); setReview({ reset: true }); }}>رجّعه للأصل</Button>}
          </div>
          {!role.editable && <p className="rounded-md bg-surface-muted p-3 text-sm text-fg-muted">دور المالك ثابت، عشان ما تنقفل المؤسسة على صاحبها. لو تبي تمنع صلاحية عن الكل، استخدم «سقف الصلاحيات».</p>}
          <PermissionMatrix
            key={`${type}${role.name}`}
            catalog={LEARNERS.includes(role.name) ? catalog.filter((p) => p.name in role.default_permissions) : catalog}
            value={value.permissions}
            onChange={(permissions) => setDraft({ ...value, permissions })}
            hiddenPages={value.hidden}
            onHiddenChange={(hidden) => setDraft({ ...value, hidden })}
            baseline={role.default_permissions}
            fixedScope={LEARNERS.includes(role.name)}
            readOnly={!canEdit || !role.editable}
          />
          {draft && (
            <div className="sticky bottom-24 z-20 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-raised p-3 shadow-[var(--glass-shadow)] md:bottom-4">
              <p role="status" className="text-sm text-fg-muted">{pending > 0 ? `باقي تختار النطاق لـ${formatNumber(pending)} صلاحية` : 'فيه تعديلات ما انحفظت'}</p>
              <div className="ms-auto flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setDraft(null)}>إلغاء</Button>
                <Button size="sm" disabled={pending > 0} onClick={() => { setReason(''); setReview({ reset: false }); }}>راجع واحفظ</Button>
              </div>
            </div>
          )}
        </>
      )}
      {review && role && (
        <Modal isOpen onClose={() => setReview(null)} title={review.reset ? `رجوع «${role.label}» للأصل` : `حفظ قالب «${role.label}»`} subtitle={`يتطبق على ${formatNumber(role.tenants)} مؤسسة`}>
          <div className="space-y-4">
            {!review.reset && (
              <ul className="max-h-52 space-y-1 overflow-y-auto text-sm text-fg">
                {differences.map(([permission, rule]) => <li key={permission}>{rule.effect === 'deny' ? 'يُسحب' : 'يُعطى'}: {labelOf(permission)}</li>)}
                {differences.length === 0 && <li className="text-fg-muted">التغيير في الصفحات الظاهرة فقط.</li>}
              </ul>
            )}
            <Textarea label="سبب التغيير" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReview(null)}>إلغاء</Button>
              <Button isLoading={saving} disabled={reason.trim().length < 5} onClick={() => void save()}>طبّق</Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
