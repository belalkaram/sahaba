'use client';

/** DAC-7: one employee's access — their roles, plus what is allowed, denied or hidden for them alone. */

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, HelpCircle } from 'lucide-react';
import { navSections, sectionLabel, userMenuItems, type NavContext } from '../../../config/navigation-registry';
import { useAuth } from '../../../context/auth-context';
import { useCan } from '../../../hooks/useCan';
import { ACCESS_PAGES } from '../../../config/access-registry.generated';
import { explainPage, pageLabel, type AccessContext } from '../../../lib/access';
import { getErrorMessage } from '../../../lib/error-message';
import { formatDateTime, formatNumber } from '../../../lib/format';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { DataState } from '../../../components/ui/data-state';
import { DatePicker } from '../../../components/ui/date-picker';
import { Modal } from '../../../components/ui/modal';
import { Select } from '../../../components/ui/select';
import { useToast } from '../../../components/ui/toast';
import type { PermissionItem } from '../../roles/lib/role-permissions';
import { accessApi, type UserAccess } from '../api';
import { applyExceptions, exceptionsBetween, pendingCount, type Grants } from '../lib/matrix';
import { useGrantLimits } from '../lib/use-access-context';
import { PermissionMatrix } from './permission-matrix';

interface Draft {
  permissions: Grants;
  hidden: string[];
  expires: string;
}

const ADMIN_PREFIXES = ['users.', 'roles.', 'tenant.', 'audit.', 'settings.', 'integrations.', 'capacity.', 'platform_plan.'];

/** `reloadKey` changes when the person's roles were saved. */
export function UserAccessPanel({ userId, reloadKey }: { userId: string; reloadKey: number }) {
  const toast = useToast();
  const { user: me, tenant } = useAuth();
  const canAssign = useCan('roles.assign');
  const { limit, pageNote } = useGrantLimits();
  const [data, setData] = useState<{ access: UserAccess; catalog: PermissionItem[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState(false);
  const [asked, setAsked] = useState('');

  const load = useCallback(async () => {
    setError(null);
    try {
      const [access, catalog] = await Promise.all([accessApi.user(userId), accessApi.catalog()]);
      setData({ access, catalog });
      setDraft(null);
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نحمّل صلاحيات المستخدم'));
    }
  }, [userId]);
  useEffect(() => void load(), [load, reloadKey]);

  const stored = useMemo<Draft | null>(() => {
    if (!data) return null;
    const { override, role_permissions } = data.access;
    return { permissions: applyExceptions(role_permissions, override?.permissions), hidden: override?.hidden_pages ?? [], expires: override?.expires_at ?? '' };
  }, [data]);

  if (error) return <DataState state="error" message={error} onRetry={() => void load()} />;
  if (!data || !stored) return <DataState state="loading" />;

  const { access, catalog } = data;
  const editable = canAssign && access.user.type === 'staff' && !access.user.is_owner && me?.id !== access.user.id;
  const value = draft ?? stored;
  const byRole = access.roles.length ? access.roles.map((r) => r.hidden_pages).reduce((a, b) => a.filter((k) => b.includes(k))) : [];
  const exceptions = exceptionsBetween(access.role_permissions, value.permissions);
  const count = Object.keys(exceptions).length + value.hidden.length;
  const pending = pendingCount(value.permissions);
  const change = (part: Partial<Draft>) => setDraft({ ...value, ...part });

  // What the person would have after saving: the same rule the API applies (roles, exceptions, ceiling).
  const permissions = Object.fromEntries(Object.entries(value.permissions).filter(([n, s]) => s !== '' && !access.ceiling.includes(n)));
  const ctx: AccessContext = { modules: tenant?.modules ?? [], permissions, access: { ...access.access, hidden: access.user.is_owner ? [] : [...byRole, ...value.hidden] } };
  const isAdmin = access.user.is_owner || Object.entries(permissions).some(([n, s]) => s === 'tenant' && ADMIN_PREFIXES.some((p) => n.startsWith(p)));
  const navContext: NavContext = { ...ctx, experience: isAdmin ? 'admin' : 'staff', learnerProfile: tenant?.profile?.learner_profile, staffProfile: access.user.type === 'staff' };
  const sections = navSections(navContext);
  const nav = [...sections.flatMap((s) => s.items), ...userMenuItems(navContext)];
  const labelOf = (name: string) => `«${catalog.find((p) => p.name === name)?.label ?? name}»`;

  const save = async (next: Draft) => {
    setSaving(true);
    try {
      const saved = await accessApi.updateUser(userId, {
        permissions: exceptionsBetween(access.role_permissions, next.permissions),
        hidden_pages: next.hidden,
        expires_at: next.expires ? new Date(next.expires).toISOString() : null,
      });
      setData({ access: saved, catalog });
      setDraft(null);
      toast.success('انحفظت صلاحيات الموظف', 'تتطبق عنده على طول، بدون ما يسجّل خروج.');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ الصلاحيات');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="space-y-4 p-5" data-testid="user-access">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-fg">
            صفحاته وصلاحياته
            {count > 0 && <Badge variant="accent" size="sm">{formatNumber(count)} استثناء عن دوره</Badge>}
          </h2>
          <p className="mt-1 text-sm text-fg-muted">
            {access.user.is_owner
              ? 'مالك المؤسسة عنده كل الصلاحيات دايماً.'
              : editable
                ? 'المحدد هنا جاي من أدواره. أي تغيير تسويه ينطبق على هذا الموظف وحده، ويظهر بلون مختلف.'
                : 'للعرض فقط.'}
          </p>
          {access.override?.expires_at && (
            <p className="mt-1 text-sm text-fg-muted">{access.override_active ? `الاستثناءات تنتهي ${formatDateTime(access.override.expires_at)}` : 'الاستثناءات انتهت مدتها، والمطبّق الآن أدواره فقط.'}</p>
          )}
        </div>
        <Button variant="secondary" size="sm" icon={<Eye size={14} aria-hidden />} onClick={() => setPreview(true)}>
          شوف اللي هيشوفه
        </Button>
      </div>

      <div className="rounded-md border border-border-subtle p-3">
        <Select
          label="ليه مش شايف صفحة معيّنة؟"
          searchable
          clearable
          placeholder="اختار الصفحة"
          value={asked}
          onValueChange={setAsked}
          options={Object.entries(ACCESS_PAGES).filter(([, p]) => p.portals.some((x) => x === 'admin' || x === 'staff') && !p.path.includes('[')).map(([key]) => ({ value: key, label: pageLabel(key, access.access) }))}
        />
        {asked && (
          <p role="status" className="mt-2 flex items-start gap-2 text-sm text-fg">
            <HelpCircle size={16} className="mt-0.5 shrink-0 text-primary" aria-hidden /> {explainPage(asked, ctx, labelOf)}
          </p>
        )}
      </div>

      <PermissionMatrix
        catalog={catalog}
        value={value.permissions}
        onChange={(p) => change({ permissions: p })}
        hiddenPages={value.hidden}
        onHiddenChange={(hidden) => change({ hidden })}
        lockedHidden={byRole}
        readOnly={!editable}
        limit={limit}
        ceiling={access.ceiling}
        baseline={access.role_permissions}
        pageNote={pageNote}
      />

      {editable && (count > 0 || draft) && (
        <div className="space-y-3 rounded-lg border border-border bg-surface-raised p-4">
          <DatePicker label="تنتهي الاستثناءات في (اختياري)" withTime value={value.expires} min={new Date().toISOString()} onValueChange={(expires) => change({ expires })} helperText="بعد هذا الوقت يرجع لصلاحيات أدواره فقط." />
          <div className="flex flex-wrap items-center gap-2">
            {pending > 0 && <p role="status" className="text-sm text-warning">باقي تختار النطاق لـ{formatNumber(pending)} صلاحية</p>}
            <div className="ms-auto flex flex-wrap gap-2">
              {count > 0 && <Button variant="secondary" size="sm" disabled={saving} onClick={() => void save({ permissions: access.role_permissions, hidden: [], expires: '' })}>رجّعه لأدواره فقط</Button>}
              {draft && <Button variant="secondary" size="sm" onClick={() => setDraft(null)}>إلغاء</Button>}
              <Button size="sm" isLoading={saving} disabled={!draft || pending > 0} onClick={() => void save(value)}>احفظ صلاحياته</Button>
            </div>
          </div>
        </div>
      )}

      <Modal isOpen={preview} onClose={() => setPreview(false)} title={`القائمة عند ${access.user.name}`} subtitle="الصفحات اللي بتظهر له بعد الحفظ، بنفس الترتيب.">
        {nav.length === 0 && <p className="text-sm text-fg-muted">ما بتظهر له أي صفحة.</p>}
        <ul className="space-y-1.5" data-testid="nav-preview">
          {nav.map((item) => (
            <li key={item.id} className="flex items-center justify-between rounded-md border border-border-subtle px-3 py-2 text-sm text-fg">
              {item.label}
              <span className="text-xs text-fg-muted">{sectionLabel(item.section, sections)}</span>
            </li>
          ))}
        </ul>
      </Modal>
    </Card>
  );
}
