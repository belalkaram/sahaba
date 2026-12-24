'use client';

import React, { useState } from 'react';
import { Badge } from '../../../components/ui/badge';
import { SearchInput } from '../../../components/ui/search-input';
import { Switch } from '../../../components/ui/switch';
import type { PageTreeProps } from './page-tree';
import { changeOf, ownRule, withChange } from './draft';

/** Closed here: nobody in these tenants can use the permission, whatever their role says, the owner included. */
export function PermissionCeiling({ registry, state, draft, onChange, readOnly }: PageTreeProps) {
  const [search, setSearch] = useState('');
  const term = search.trim();
  return (
    <div className="space-y-4">
      <p className="text-sm text-fg-muted">الصلاحية اللي تقفلها هنا محدش يقدر يستخدمها ولا يعطيها لغيره، حتى مالك المؤسسة.</p>
      <SearchInput value={search} onChange={setSearch} placeholder="دوّر على صلاحية…" />
      {registry.modules.map((m) => {
        const items = registry.permissions.filter((p) => p.module === m.key && (!term || p.label.includes(term) || p.name.includes(term)));
        return items.length === 0 ? null : (
          <section key={m.key} className="rounded-lg border border-border bg-surface">
            <h3 className="border-b border-border-subtle px-4 py-3 text-sm font-bold text-fg">{m.label}</h3>
            <ul className="grid gap-x-6 sm:grid-cols-2">
              {items.map((p) => {
                const own = ownRule(state, draft, 'permissions', p.name)?.state === 'closed';
                const savedHere = state.rules.permissions?.[p.name]?.state === 'closed';
                const above = state.closed_permissions.includes(p.name) && !savedHere;
                return (
                  <li key={p.name} data-ceiling={p.name} className="flex items-center gap-3 border-b border-border-subtle px-4 py-2.5">
                    <span className="min-w-0 flex-1 text-sm text-fg">
                      {p.label} {changeOf(draft, 'permissions', p.name) && <Badge variant="accent" size="sm">اتغيّرت</Badge>}
                      {above && <span className="block text-xs text-fg-muted">مقفولة من مستوى أعلى</span>}
                    </span>
                    <Switch ariaLabel={p.label} checked={!own && !above} disabled={readOnly || above} onChange={(open) => onChange(withChange(state, draft, { section: 'permissions', key: p.name, state: open ? 'inherit' : 'closed' }))} />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
