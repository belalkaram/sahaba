'use client';

import React, { useMemo, useState } from 'react';
import { Lock } from 'lucide-react';
import { ACCESS_PAGES } from '../../../config/access-registry.generated';
import { cn } from '../../../lib/cn';
import { formatNumber } from '../../../lib/format';
import { Badge } from '../../../components/ui/badge';
import { Checkbox } from '../../../components/ui/checkbox';
import { SearchInput } from '../../../components/ui/search-input';
import { Select } from '../../../components/ui/select';
import { Switch } from '../../../components/ui/switch';
import { scopeLabel, type PermissionItem } from '../../roles/lib/role-permissions';
import { buildMatrix, rowScope, rowScopes, setRowScope, toggle, VERB_LABELS, type Grants, type MatrixCell, type MatrixRow, type Verb } from '../lib/matrix';

export interface PermissionMatrixProps {
  catalog: PermissionItem[];
  value: Grants;
  onChange: (next: Grants) => void;
  hiddenPages: string[];
  onHiddenChange: (next: string[]) => void;
  /** Hidden by every role of the person: shown, but not reversible here. */
  lockedHidden?: string[];
  readOnly?: boolean;
  /** Only what the editor holds can be given. Null = everything (an owner, or the super admin). */
  limit?: Record<string, string> | null;
  /** Permissions the platform closed for this tenant. */
  ceiling?: string[];
  /** Marks what differs from this set (a person's roles, or a role's default). */
  baseline?: Grants;
  /** Students and parents: their scope is fixed, a permission is only on or off. */
  fixedScope?: boolean;
  /** Short reason when a page is not open for the tenant now. */
  pageNote?: (page: string) => string | null;
}

const COLUMNS = ['view', 'create', 'update', 'delete'] as const;

export function PermissionMatrix({ catalog, value, onChange, hiddenPages, onHiddenChange, lockedHidden = [], readOnly = false, limit = null, ceiling = [], baseline, fixedScope = false, pageNote }: PermissionMatrixProps) {
  const [search, setSearch] = useState('');
  const pages = useMemo(() => buildMatrix(catalog), [catalog]);
  const term = search.trim();
  const shown = term ? pages.filter((p) => p.label.includes(term) || p.rows.some((r) => r.label.includes(term) || r.cells.some((c) => c.permission.label.includes(term)))) : pages;

  const setHidden = (key: string, visible: boolean) => onHiddenChange(visible ? hiddenPages.filter((k) => k !== key) : [...hiddenPages, key]);

  return (
    <div className="space-y-3">
      <SearchInput value={search} onChange={setSearch} placeholder="دوّر على صفحة أو صلاحية…" />
      {shown.map((page) => {
        const definition = ACCESS_PAGES[page.key];
        const canHide = !!definition && !definition.locked;
        const lockedOff = lockedHidden.includes(page.key);
        const visible = !hiddenPages.includes(page.key) && !lockedOff;
        const on = page.rows.reduce((n, r) => n + r.cells.filter((c) => c.permission.name in value).length, 0);
        const note = pageNote?.(page.key);
        return (
          <section key={page.key} data-matrix-page={page.key} className={cn('rounded-lg border border-border bg-surface', !visible && 'opacity-80')}>
            <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border-subtle px-4 py-2.5">
              <h3 className="text-sm font-bold text-fg">{page.label}</h3>
              <span className="text-xs text-fg-muted">{on === 0 ? 'بدون صلاحيات' : `${formatNumber(on)} صلاحية`}</span>
              {note && <Badge variant="warning" size="sm">{note}</Badge>}
              {canHide && (
                <span className="ms-auto flex items-center gap-2 text-xs text-fg-muted">
                  {lockedOff ? 'مخفية من الدور' : visible ? 'ظاهرة' : 'مخفية'}
                  <Switch ariaLabel={`إظهار صفحة ${page.label}`} checked={visible} disabled={readOnly || lockedOff} onChange={(v) => setHidden(page.key, v)} />
                </span>
              )}
            </header>
            <div className="divide-y divide-border-subtle">
              {page.rows.map((row) => (
                <Row key={row.id} row={row} {...{ value, onChange, readOnly, limit, ceiling, baseline, fixedScope }} />
              ))}
            </div>
          </section>
        );
      })}
      {shown.length === 0 && <p className="py-8 text-center text-sm text-fg-muted">ما فيه صفحة أو صلاحية بهذا الاسم.</p>}
    </div>
  );
}

type RowProps = Required<Pick<PermissionMatrixProps, 'value' | 'onChange' | 'readOnly' | 'ceiling' | 'fixedScope'>> & Pick<PermissionMatrixProps, 'limit' | 'baseline'> & { row: MatrixRow };

function Row({ row, value, onChange, readOnly, limit, ceiling, baseline, fixedScope }: RowProps) {
  const scope = rowScope(row, value);
  const scopes = rowScopes(row);
  const cells = (verb: Verb) => row.cells.filter((c) => c.verb === verb);
  const special = cells('special');

  const cell = ({ permission, verb }: MatrixCell) => {
    const name = permission.name;
    const on = name in value;
    const closed = ceiling.includes(name);
    const beyond = !!limit && !(name in limit);
    const changed = baseline !== undefined && baseline[name] !== value[name];
    return (
      <span key={name} title={closed ? 'قافلتها إدارة المنصة' : beyond ? 'ما تقدر تعطي صلاحية مو عندك' : permission.label} className={cn('inline-flex items-center gap-1 rounded-sm px-1', changed && 'bg-accent-subtle')}>
        <Checkbox
          data-permission={name}
          aria-label={permission.label}
          label={verb === 'special' ? permission.label : VERB_LABELS[verb]}
          checked={on && !closed}
          indeterminate={value[name] === ''}
          disabled={readOnly || closed || beyond || (fixedScope && !on && !(baseline && name in baseline))}
          onChange={() => {
            if (!fixedScope) return onChange(toggle(row, name, value));
            const next = { ...value };
            if (on) delete next[name];
            else next[name] = baseline![name];
            onChange(next);
          }}
        />
        {closed && <Lock size={12} className="text-fg-subtle" aria-hidden />}
      </span>
    );
  };

  return (
    <div className="grid gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[minmax(8rem,1fr)_minmax(0,3fr)_minmax(10rem,12rem)] md:items-center">
      <p className="text-sm font-medium text-fg">{row.label}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {COLUMNS.flatMap((verb) => cells(verb)).map(cell)}
        {special.map(cell)}
      </div>
      <div>
        {scope !== null && fixedScope && <span className="text-xs text-fg-muted">{scopeLabel(value[row.cells.find((c) => c.permission.name in value)!.permission.name])}</span>}
        {scope !== null && !fixedScope && (scopes.length === 1 || readOnly) && <span className="text-xs text-fg-muted">{scope === 'mixed' ? 'نطاقات مختلفة' : scopeLabel(scope || scopes[0])}</span>}
        {scope !== null && !fixedScope && scopes.length > 1 && !readOnly && (
          <Select
            controlSize="sm"
            aria-label={`نطاق: ${row.label}`}
            placeholder={scope === 'mixed' ? 'نطاقات مختلفة' : 'على مين تنطبق؟'}
            options={scopes.map((s) => ({ value: s, label: scopeLabel(s) }))}
            value={scope === 'mixed' ? '' : scope}
            error={scope === '' ? 'اختر النطاق' : undefined}
            onValueChange={(s) => s && onChange(setRowScope(row, s, value))}
          />
        )}
      </div>
    </div>
  );
}
