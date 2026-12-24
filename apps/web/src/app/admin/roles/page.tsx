'use client';

/**
 * /admin/roles (DAC-7): the academy's roles as a page × action matrix. Built-in roles are read-only: copy, then edit
 * the copy (OD-59). The API checks every grant again: nobody gives more than they hold.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Copy, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { DataState } from '../../../components/ui/data-state';
import { Input } from '../../../components/ui/input';
import { PageHeader } from '../../../components/ui/page-header';
import { useToast } from '../../../components/ui/toast';
import { useAuth } from '../../../context/auth-context';
import { accessApi, type RoleRecord } from '../../../features/access/api';
import { PermissionMatrix } from '../../../features/access/components/permission-matrix';
import { pendingCount, type Grants } from '../../../features/access/lib/matrix';
import { useGrantLimits } from '../../../features/access/lib/use-access-context';
import type { PermissionItem } from '../../../features/roles/lib/role-permissions';
import { useCan } from '../../../hooks/useCan';
import { cn } from '../../../lib/cn';
import { getErrorMessage } from '../../../lib/error-message';
import { formatNumber } from '../../../lib/format';

interface Draft {
  /** null = a role that is not saved yet */
  id: string | null;
  label: string;
  permissions: Grants;
  hidden: string[];
  readOnly: boolean;
}

const LEARNER_ROLES = ['student', 'parent'];
const toDraft = (role: RoleRecord, readOnly: boolean): Draft => ({ id: role.id, label: role.label, permissions: role.permissions, hidden: role.hidden_pages, readOnly });
const newName = () => `role_${Date.now().toString(36)}`;

export default function RolesPage() {
  const toast = useToast();
  const confirm = useConfirm();
  const { session } = useAuth();
  const { limit, pageNote } = useGrantLimits();
  const canCreate = useCan('roles.create');
  const canUpdate = useCan('roles.update');
  const canDelete = useCan('roles.delete');
  const [data, setData] = useState<{ roles: RoleRecord[]; catalog: PermissionItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [roles, catalog] = await Promise.all([accessApi.roles(), accessApi.catalog()]);
      setData({ roles, catalog });
      return roles;
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نحمّل الأدوار'));
      return null;
    }
  }, []);
  useEffect(() => void load(), [load]);

  if (error) return <DataState state="error" message={error} onRetry={() => void load()} />;
  if (!data) return <DataState state="loading" />;

  const held = session?.roles.map((r) => r.name) ?? [];
  const isReadOnly = (role: RoleRecord) => role.is_system || !canUpdate || (limit !== null && held.includes(role.name));

  const open = async (next: Draft) => {
    if (dirty && !(await confirm({ title: 'فيه تعديلات ما انحفظت', description: 'لو كمّلت بتضيع التعديلات على هذا الدور.', confirmText: 'كمّل بدون حفظ' }))) return;
    setDraft(next);
    setDirty(next.id === null);
  };
  const copyOf = (role: RoleRecord): Draft => ({
    id: null,
    label: `نسخة من ${role.label}`,
    // Only what the editor may give: the rest would be refused on save.
    permissions: Object.fromEntries(Object.entries(role.permissions).filter(([name]) => !limit || name in limit)),
    hidden: role.hidden_pages,
    readOnly: false,
  });
  const change = (part: Partial<Draft>) => {
    setDraft((d) => d && { ...d, ...part });
    setDirty(true);
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const body = { label: draft.label.trim(), permissions: draft.permissions, hidden_pages: draft.hidden };
      const id = draft.id ?? (await accessApi.createRole({ name: newName(), ...body }));
      if (draft.id) await accessApi.updateRole(draft.id, body);
      const roles = await load();
      const saved = roles?.find((r) => r.id === id);
      if (saved) setDraft(toDraft(saved, isReadOnly(saved)));
      setDirty(false);
      toast.success('انحفظ الدور');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ الدور');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (role: RoleRecord) => {
    if (!(await confirm({ title: `حذف «${role.label}»؟`, description: 'ما تقدر ترجّعه بعد الحذف.', confirmText: 'احذف الدور', isDestructive: true }))) return;
    try {
      await accessApi.deleteRole(role.id);
      setDraft(null);
      setDirty(false);
      await load();
      toast.success('انحذف الدور');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحذف الدور');
    }
  };

  const selected = draft?.id ? data.roles.find((r) => r.id === draft.id) : undefined;
  const pending = draft ? pendingCount(draft.permissions) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="الأدوار والصلاحيات"
        description="كل دور يحدد أي صفحات تظهر لصاحبه، ووش يقدر يسوي في كل صفحة. الأدوار الأساسية للقراءة فقط: انسخها وعدّل النسخة."
        actions={
          canCreate && (
            <Button icon={<Plus size={16} aria-hidden />} onClick={() => void open({ id: null, label: '', permissions: {}, hidden: [], readOnly: false })}>
              دور جديد
            </Button>
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <nav aria-label="الأدوار" className="space-y-2">
          {data.roles.map((role) => (
            <button
              key={role.id}
              type="button"
              data-role={role.name}
              aria-current={draft?.id === role.id}
              onClick={() => void open(toDraft(role, isReadOnly(role)))}
              className={cn('w-full rounded-md border px-4 py-3 text-start transition-colors', draft?.id === role.id ? 'border-primary bg-primary-subtle' : 'border-border bg-surface hover:border-border-strong')}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-fg">{role.label}</span>
                {role.is_system && <Badge size="sm">أساسي</Badge>}
              </span>
              <span className="mt-0.5 block text-xs text-fg-muted">
                {formatNumber(Object.keys(role.permissions).length)} صلاحية · {formatNumber(role.users_count ?? 0)} مستخدم
              </span>
            </button>
          ))}
        </nav>

        {!draft ? (
          <Card className="grid place-items-center gap-3 p-10 text-center">
            <ShieldCheck size={28} strokeWidth={1.5} className="text-fg-subtle" aria-hidden />
            <p className="text-sm text-fg-muted">اختار دور عشان تشوف صلاحياته، أو سوّ دور جديد.</p>
          </Card>
        ) : (
          <div className="min-w-0 space-y-4">
            <Card className="space-y-4 p-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                {draft.readOnly ? <h2 className="text-lg font-bold text-fg">{draft.label}</h2> : <Input label="اسم الدور" value={draft.label} maxLength={100} placeholder="مثلاً: مسؤول الاستقبال" onChange={(e) => change({ label: e.target.value })} />}
                <div className="flex gap-2">
                  {selected && canCreate && !LEARNER_ROLES.includes(selected.name) && (
                    <Button variant="secondary" size="sm" icon={<Copy size={14} aria-hidden />} onClick={() => void open(copyOf(selected))}>
                      انسخ وعدّل
                    </Button>
                  )}
                  {selected && !selected.is_system && canDelete && (
                    <Button variant="danger" size="sm" icon={<Trash2 size={14} aria-hidden />} onClick={() => void remove(selected)}>
                      احذف
                    </Button>
                  )}
                </div>
              </div>
              {draft.id === null && (
                <div>
                  <p className="mb-2 text-xs text-fg-muted">ابدأ من دور جاهز وعدّل عليه:</p>
                  <div className="flex flex-wrap gap-2">
                    {data.roles.filter((r) => !LEARNER_ROLES.includes(r.name) && r.name !== 'owner').map((r) => (
                      <Button key={r.id} size="sm" variant="secondary" onClick={() => change({ permissions: copyOf(r).permissions, hidden: r.hidden_pages })}>
                        {r.label}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              {draft.readOnly && selected?.is_system && <p className="text-sm text-fg-muted">هذا دور أساسي تحدده المنصة. لو تبي تغيّر فيه، انسخه وعدّل النسخة.</p>}
            </Card>

            <PermissionMatrix
              key={draft.id ?? 'new'}
              catalog={data.catalog}
              value={draft.permissions}
              onChange={(permissions) => change({ permissions })}
              hiddenPages={draft.hidden}
              onHiddenChange={(hidden) => change({ hidden })}
              readOnly={draft.readOnly}
              limit={limit}
              ceiling={session?.access?.ceiling}
              pageNote={pageNote}
            />

            {!draft.readOnly && dirty && (
              <SaveBar pending={pending} disabled={!draft.label.trim()} saving={saving} onSave={() => void save()} onCancel={() => { setDraft(selected ? toDraft(selected, isReadOnly(selected)) : null); setDirty(false); }} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SaveBar({ pending, disabled, saving, onSave, onCancel }: { pending: number; disabled: boolean; saving: boolean; onSave: () => void; onCancel: () => void }) {
  return (
    <div className="sticky bottom-24 z-20 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-raised p-3 shadow-[var(--glass-shadow)] md:bottom-4">
      <p role="status" className={cn('text-sm', pending > 0 ? 'text-warning' : 'text-fg-muted')}>
        {pending > 0 ? `باقي تختار النطاق لـ${formatNumber(pending)} صلاحية` : 'فيه تعديلات ما انحفظت'}
      </p>
      <div className="ms-auto flex gap-2">
        <Button variant="secondary" size="sm" onClick={onCancel}>إلغاء</Button>
        <Button size="sm" isLoading={saving} disabled={disabled || pending > 0} onClick={onSave}>احفظ</Button>
      </div>
    </div>
  );
}
