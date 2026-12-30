'use client';

/**
 * DAC-5: the super admin's console. Pick who (everyone, one account type, one tenant), switch pages and services, see
 * what the change does, then apply it with a reason. The server decides; the switches only show the draft.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../lib/api-client';
import { getErrorMessage } from '../../../lib/error-message';
import { formatNumber } from '../../../lib/format';
import { platformApi } from '../../../lib/platform-api';
import type { Tenant } from '../../../types';
import { Button } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { DataState } from '../../../components/ui/data-state';
import { Select } from '../../../components/ui/select';
import { Tabs } from '../../../components/ui/tabs';
import { useToast } from '../../../components/ui/toast';
import { usePlatformCan } from '../platform-session';
import { accessPolicyApi, type ChangeSet, type Impact, type Registry, type Scope, type ScopeKind, type ScopeState } from './api';
import { ChangeHistory } from './change-history';
import { draftSize, EMPTY_DRAFT, toChangeSet, type Draft } from './draft';
import { ImpactReview } from './impact-review';
import { PageTree } from './page-tree';
import { PermissionCeiling } from './permission-ceiling';
import { RoleTemplates } from './role-templates';
import { ConfirmationCancelled, useConfirmed } from './use-confirmed';

type Pending = { title: string; impact: Impact; send: (reason: string) => Promise<unknown> };

const GATE_NOTES: Record<string, string> = {
  report: 'القفل الحين في وضع التجربة: ينسجّل بس، والسيرفر ما يمنع أحد.',
  off: 'القفل متوقف من إعدادات السيرفر، فالتغييرات هنا مو مطبّقة.',
};

/** `initialTenant`: the academy the link was opened for (`/platform/access?tenant=<id>`). */
export function AccessConsole({ initialTenant }: { initialTenant?: string }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { run, dialog } = useConfirmed();
  const canEdit = usePlatformCan('access.manage');
  const [registry, setRegistry] = useState<Registry | null>(null);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [scope, setScope] = useState<Scope>(initialTenant ? { scope: 'tenant', scope_key: initialTenant } : { scope: 'platform', scope_key: '*' });
  const latest = useRef(0);
  const [state, setState] = useState<ScopeState | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [tab, setTab] = useState('pages');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  const loadRegistry = useCallback(async () => {
    setError(null);
    try {
      const [reg, list] = await Promise.all([accessPolicyApi.registry(), platformApi.getTenants().catch(() => [])]);
      setTenants(list);
      setRegistry(reg);
      // A link to an academy that is gone: ask which one instead of showing an error.
      if (list.length > 0) setScope((now) => (now.scope === 'tenant' && now.scope_key && !list.some((t) => t.id === now.scope_key) ? { scope: 'tenant', scope_key: '' } : now));
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نحمّل لوحة التحكم'));
    }
  }, []);
  useEffect(() => void loadRegistry(), [loadRegistry]);

  const loadState = useCallback(async (target: Scope) => {
    // Only the last academy picked may fill the screen, whichever answer arrives last.
    const turn = ++latest.current;
    setState(null);
    setDraft(EMPTY_DRAFT);
    setError(null);
    if (!target.scope_key) return;
    try {
      const loaded = await accessPolicyApi.state(target);
      if (turn === latest.current) setState(loaded);
    } catch (err) {
      if (turn === latest.current) setError(getErrorMessage(err, 'ما قدرنا نحمّل الإعدادات'));
    }
  }, []);
  useEffect(() => void loadState(scope), [loadState, scope]);

  const changes = draftSize(draft);

  const pick = async (next: Scope) => {
    if (changes > 0 && !(await confirm({ title: 'فيه تغييرات ما تطبّقت', description: 'لو انتقلت بتضيع.', confirmText: 'انتقل بدون تطبيق' }))) return;
    setScope(next);
    // Keeps a refresh, or a copied link, on what is on the screen.
    window.history.replaceState(null, '', next.scope === 'tenant' && next.scope_key ? `?tenant=${next.scope_key}` : window.location.pathname);
  };

  const review = async (title: string, ask: () => Promise<Impact>, send: (version: number, reason: string) => Promise<unknown>) => {
    setBusy(true);
    try {
      const impact = await ask();
      setPending({ title, impact, send: (reason) => send(impact.version, reason) });
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحسب التأثير');
    } finally {
      setBusy(false);
    }
  };
  const reviewSet = (title: string, set: ChangeSet) =>
    review(title, () => accessPolicyApi.preview(scope, set), (version, reason) => accessPolicyApi.apply(scope, set, version, reason));

  const apply = async (reason: string) => {
    if (!pending) return;
    setBusy(true);
    try {
      await run(() => pending.send(reason));
      setPending(null);
      toast.success('تطبّق التغيير', 'اللي شغّالين الحين بيشوفونه بدون ما يسجّلون خروج.');
      await Promise.all([loadState(scope), loadRegistry()]);
    } catch (err) {
      if (err instanceof ConfirmationCancelled) return;
      if (err instanceof ApiError && err.code === 'ACCESS_VERSION_CONFLICT') {
        setPending(null);
        await loadState(scope);
      }
      toast.fromError(err, 'ما قدرنا نطبّق التغيير');
    } finally {
      setBusy(false);
    }
  };

  if (error) return <DataState state="error" message={error} onRetry={() => void (registry ? loadState(scope) : loadRegistry())} />;
  if (!registry) return <DataState state="loading" />;

  const special = (kind: ScopeKind, key: string) => (registry.exceptions.some((e) => e.scope === kind && e.scope_key === key) ? ' (لها إعداد خاص)' : '');

  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-5">
        <Tabs
          tabs={[{ id: 'platform', label: 'كل المنصة' }, { id: 'type', label: 'نوع حساب' }, { id: 'tenant', label: 'مؤسسة معيّنة' }]}
          activeTab={scope.scope}
          onChange={(kind) => void pick({ scope: kind as ScopeKind, scope_key: kind === 'platform' ? '*' : kind === 'type' ? (registry.types[0]?.key ?? '') : '' })}
        />
        {scope.scope === 'type' && (
          <Select label="نوع الحساب" value={scope.scope_key} onValueChange={(key) => void pick({ scope: 'type', scope_key: key })} options={registry.types.map((t) => ({ value: t.key, label: t.label + special('type', t.key) }))} />
        )}
        {scope.scope === 'tenant' && (
          <Select label="المؤسسة" searchable placeholder="اختار المؤسسة" value={scope.scope_key} onValueChange={(key) => void pick({ scope: 'tenant', scope_key: key })} options={tenants.map((t) => ({ value: t.id, label: t.name + special('tenant', t.id) }))} />
        )}
        <p className="text-sm text-fg-muted">
          {scope.scope === 'platform' ? 'اللي تقفله هنا يتقفل عند الكل، ومحد يقدر يفتحه لحاله.' : scope.scope === 'type' ? 'ينطبق على كل الحسابات من هذا النوع، إلا المؤسسة اللي لها إعداد خاص.' : 'ينطبق على هذي المؤسسة وحدها.'}
        </p>
      </Card>

      {state && GATE_NOTES[state.gate_mode] && <p role="alert" className="rounded-md bg-warning-subtle p-3 text-sm text-warning-subtle-fg">{GATE_NOTES[state.gate_mode]}</p>}
      {!canEdit && <p className="text-sm text-fg-muted">حسابك يعرض الإعدادات فقط.</p>}

      <div className="max-w-full overflow-x-auto">
        <Tabs
          variant="underline"
          tabs={[{ id: 'pages', label: 'الصفحات والخدمات' }, { id: 'ceiling', label: 'سقف الصلاحيات' }, { id: 'roles', label: 'قوالب الأدوار' }, { id: 'history', label: 'السجل' }]}
          activeTab={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'roles' ? (
        <RoleTemplates registry={registry} canEdit={canEdit} run={run} />
      ) : !scope.scope_key ? (
        <p className="py-10 text-center text-sm text-fg-muted">اختار المؤسسة الأول.</p>
      ) : !state ? (
        <DataState state="loading" />
      ) : tab === 'history' ? (
        <ChangeHistory
          key={`${scope.scope}${scope.scope_key}${state.version}`}
          scope={scope}
          canRevert={canEdit}
          onRevert={(item) => void review(`التراجع عن: ${item.reason}`, () => accessPolicyApi.previewRevert(item.id), (version, reason) => accessPolicyApi.revert(item.id, version, reason))}
        />
      ) : (
        <>
          {tab === 'pages' && scope.scope === 'tenant' && canEdit && (
            <Select
              label="انسخ إعدادات مؤسسة ثانية"
              searchable
              placeholder="اختار المؤسسة اللي تنسخ منها"
              value=""
              onValueChange={(key) => key && void reviewSet(`نسخ إعدادات «${tenants.find((t) => t.id === key)?.name}» إلى «${state.name}»`, { copy_from: key })}
              options={tenants.filter((t) => t.id !== scope.scope_key).map((t) => ({ value: t.id, label: t.name }))}
            />
          )}
          {tab === 'pages' ? <PageTree {...{ registry, state, draft }} onChange={setDraft} readOnly={!canEdit} /> : <PermissionCeiling {...{ registry, state, draft }} onChange={setDraft} readOnly={!canEdit} />}
          {changes > 0 && (
            <div className="sticky bottom-24 z-20 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-raised p-3 shadow-[var(--glass-shadow)] md:bottom-4">
              <p role="status" className="text-sm text-fg">{formatNumber(changes)} تغيير للحين ما تطبّق</p>
              <div className="ms-auto flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setDraft(EMPTY_DRAFT)}>إلغاء</Button>
                <Button size="sm" isLoading={busy && !pending} onClick={() => void reviewSet(`على: ${state.name}`, toChangeSet(draft))}>راجع التأثير</Button>
              </div>
            </div>
          )}
        </>
      )}
      {pending && <ImpactReview impact={pending.impact} title={pending.title} registry={registry} busy={busy} onClose={() => setPending(null)} onApply={(reason) => void apply(reason)} />}
      {dialog}
    </div>
  );
}
