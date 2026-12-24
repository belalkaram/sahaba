'use client';

import React, { useMemo, useState } from 'react';
import { CalendarClock, Lock, SlidersHorizontal } from 'lucide-react';
import type { AccessPortal } from '../../../config/access-registry.generated';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { SearchInput } from '../../../components/ui/search-input';
import { Switch } from '../../../components/ui/switch';
import { Tabs } from '../../../components/ui/tabs';
import { cn } from '../../../lib/cn';
import { formatNumber } from '../../../lib/format';
import type { Registry, RegistryPage, ScopeState } from './api';
import { changeOf, switchPage, viewPages, withChange, type Draft, type PageView } from './draft';
import { PageSettings } from './page-settings';

const PORTALS: Record<AccessPortal, string> = { admin: 'إدارة المؤسسة', staff: 'المعلم والموظف', student: 'الطالب', parent: 'ولي الأمر', public: 'الصفحات العامة', platform: 'لوحة المنصة' };

export interface PageTreeProps {
  registry: Registry;
  state: ScopeState;
  draft: Draft;
  onChange: (next: Draft) => void;
  readOnly: boolean;
}

/** Portal → module → page, each with one switch and the reason it is open or closed. */
export function PageTree({ registry, state, draft, onChange, readOnly }: PageTreeProps) {
  const [portal, setPortal] = useState<AccessPortal>('admin');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<RegistryPage | null>(null);
  const views = useMemo(() => viewPages(registry.pages, state, draft), [registry.pages, state, draft]);
  const portals = (Object.keys(PORTALS) as AccessPortal[]).filter((p) => p !== 'platform' || state.scope === 'platform');
  const labelOf = (key: string | null) => registry.pages.find((p) => p.key === key)?.label ?? registry.modules.find((m) => m.key === key)?.label ?? key;

  const term = search.trim();
  const pages = registry.pages.filter((p) => !p.redirect && (term ? portals.some((x) => p.portals.includes(x)) && (p.label.includes(term) || p.path.includes(term)) : p.portals.includes(portal)));
  const groups = [...new Set(pages.map((p) => p.module ?? ''))].map((key) => ({ key, pages: pages.filter((p) => (p.module ?? '') === key) }));

  const why = (view: PageView): string | null => {
    if (view.open) return null;
    if (view.source === 'module') return `خدمة «${labelOf(view.by)}» مقفولة`;
    if (view.source === 'above') return view.by === 'platform' ? 'مقفولة على كل المنصة' : 'مقفولة لنوع الحساب';
    if (view.source === 'needs') return `محتاجة «${labelOf(view.by)}»`;
    return state.scope === 'tenant' ? 'مقفولة لهذي المؤسسة' : 'مقفولة من هنا';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 max-w-full overflow-x-auto">
          <Tabs tabs={portals.map((p) => ({ id: p, label: PORTALS[p] }))} activeTab={portal} onChange={(id) => { setPortal(id as AccessPortal); setSearch(''); }} />
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder="دوّر على صفحة…" className="w-full sm:ms-auto sm:w-64" />
      </div>

      {groups.map((group) => {
        const catalog = registry.modules.find((m) => m.key === group.key);
        const current = state.modules.find((m) => m.key === group.key);
        const change = changeOf(draft, 'modules', group.key);
        const moduleOpen = change ? change.state !== 'closed' : (current?.open ?? true);
        const heldAbove = !!current && !current.open && !!current.closed_by && current.closed_by !== state.scope;
        const fixed = !catalog || catalog.locked || current?.allowed === false || heldAbove;
        return (
          <section key={group.key} data-module={group.key} className="rounded-lg border border-border bg-surface">
            <header className="flex items-center gap-3 border-b border-border-subtle px-4 py-3">
              <div className="min-w-0">
                <h3 className="flex flex-wrap items-center gap-2 text-sm font-bold text-fg">
                  {catalog?.label ?? (portal === 'platform' ? 'المنصة' : 'صفحات عامة')}
                  {change && <Badge variant="accent" size="sm">اتغيّر</Badge>}
                </h3>
                <p className="text-xs text-fg-muted">
                  {current?.allowed === false ? 'غير متاحة لنوع هذا الحساب' : heldAbove ? 'مقفولة من مستوى أعلى' : `${formatNumber(group.pages.filter((p) => views[p.key]?.open).length)} من ${formatNumber(group.pages.length)} مفتوحة`}
                </p>
              </div>
              {catalog && !catalog.locked && (
                <span className="ms-auto">
                  <Switch
                    ariaLabel={`خدمة ${catalog.label}`}
                    checked={moduleOpen && current?.allowed !== false}
                    disabled={readOnly || fixed}
                    onChange={(open) => onChange(withChange(state, draft, { section: 'modules', key: group.key, state: open ? (state.scope === 'tenant' ? 'open' : 'inherit') : 'closed' }))}
                  />
                </span>
              )}
            </header>
            <ul className="divide-y divide-border-subtle">
              {group.pages.map((page) => {
                const view = views[page.key];
                const reason = why(view);
                const label = draft.labels[page.key] ?? state.rules.labels?.[page.key] ?? page.label;
                const cannot = view.source === 'module' || (view.source === 'above' && view.by === 'platform');
                return (
                  <li key={page.key} data-page={page.key} className={cn('flex items-center gap-3 px-4 py-2.5', page.parent && 'ps-9')}>
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-2 text-sm text-fg">
                        <span className={cn(!view.open && 'text-fg-muted')}>{label}</span>
                        {view.changed && <Badge variant="accent" size="sm">اتغيّرت</Badge>}
                        {view.scheduled && <CalendarClock size={14} className="text-warning" aria-label="لها موعد" />}
                        {page.locked && <span className="inline-flex items-center gap-1 text-xs text-fg-subtle"><Lock size={12} aria-hidden /> أساسية</span>}
                      </p>
                      <p className="truncate text-xs text-fg-muted">
                        {reason ?? <span dir="ltr">{page.path}</span>}
                        {page.dependents.length > 0 && ` · تعتمد عليها ${formatNumber(page.dependents.length)} صفحة`}
                      </p>
                    </div>
                    {!readOnly && (
                      <Button variant="ghost" size="sm" aria-label={`إعدادات ${page.label}`} icon={<SlidersHorizontal size={16} aria-hidden />} onClick={() => setEditing(page)} />
                    )}
                    <Switch
                      ariaLabel={`صفحة ${page.label}`}
                      checked={view.open}
                      disabled={readOnly || page.locked || cannot || view.source === 'needs'}
                      onChange={(open) => onChange(switchPage(state, draft, page.key, open))}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {groups.length === 0 && <p className="py-10 text-center text-sm text-fg-muted">ما فيه صفحة بهذا الاسم.</p>}
      {editing && <PageSettings key={editing.key} page={editing} {...{ state, draft, onChange }} onClose={() => setEditing(null)} />}
    </div>
  );
}
