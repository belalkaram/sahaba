/** The super admin's unsaved changes for one scope, and how each page looks with them (DAC-5). No React here. */

import type { Change, ChangeSet, RegistryPage, Rule, ScopeState, Section } from './api';

export interface Draft {
  changes: Record<string, Change>;
  labels: Record<string, string | null>;
  order: Record<string, number | null>;
}

export const EMPTY_DRAFT: Draft = { changes: {}, labels: {}, order: {} };
const id = (section: Section, key: string) => `${section}:${key}`;

export function draftSize(d: Draft): number {
  return Object.keys(d.changes).length + Object.keys(d.labels).length + Object.keys(d.order).length;
}

export function changeOf(d: Draft, section: Section, key: string): Change | undefined {
  return d.changes[id(section, key)];
}

/** The rule this scope itself will hold: the draft's, else the saved one. Undefined = follows the scope above. */
export function ownRule(state: ScopeState, d: Draft, section: Section, key: string): Rule | undefined {
  const change = changeOf(d, section, key);
  if (!change) return state.rules[section]?.[key];
  if (change.state === 'inherit') return undefined;
  return { state: change.state, message: change.message ?? undefined, from: change.from ?? undefined, until: change.until ?? undefined };
}

const same = (a: Rule | undefined, b: Rule | undefined) =>
  a?.state === b?.state && (a?.message || '') === (b?.message || '') && time(a?.from) === time(b?.from) && time(a?.until) === time(b?.until);
const time = (value?: string | null) => (value ? new Date(value).getTime() : 0);

/** Records one change, or forgets it when it puts the saved value back. */
export function withChange(state: ScopeState, d: Draft, change: Change): Draft {
  const changes = { ...d.changes, [id(change.section, change.key)]: change };
  const saved = state.rules[change.section]?.[change.key];
  const wanted = change.state === 'inherit' ? undefined : { state: change.state, message: change.message ?? undefined, from: change.from ?? undefined, until: change.until ?? undefined };
  const isTenantModule = change.section === 'modules' && state.scope === 'tenant';
  const unchanged = isTenantModule ? (state.modules.find((m) => m.key === change.key)?.open ?? false) === (change.state === 'open') : same(saved, wanted);
  if (unchanged) delete changes[id(change.section, change.key)];
  return { ...d, changes };
}

/** What a page's switch does: closing writes a closure; opening removes it, or opens over the type's closure. */
export function switchPage(state: ScopeState, d: Draft, key: string, open: boolean): Draft {
  if (!open) return withChange(state, d, { section: 'pages', key, state: 'closed' });
  const current = state.pages.find((p) => p.key === key);
  const inherited = current && !current.open && current.reason === 'type' && state.scope === 'tenant';
  return withChange(state, d, { section: 'pages', key, state: inherited ? 'open' : 'inherit' });
}

export interface PageView {
  open: boolean;
  /** Who or what decides: this scope, a scope above, a page it needs, a service that is off. */
  source: 'here' | 'above' | 'needs' | 'module' | null;
  by: string | null;
  changed: boolean;
  scheduled: boolean;
}

/** How every page looks with the draft. The server's preview is the final word; this keeps the switches honest. */
export function viewPages(pages: RegistryPage[], state: ScopeState, d: Draft): Record<string, PageView> {
  const byKey = new Map(pages.map((p) => [p.key, p]));
  const saved = new Map(state.pages.map((p) => [p.key, p]));
  const out: Record<string, PageView> = {};
  const now = Date.now();

  const moduleOpen = (module: string): boolean => {
    const change = changeOf(d, 'modules', module);
    const current = state.modules.find((m) => m.key === module);
    if (!change) return current?.open ?? true;
    return change.state === 'inherit' ? true : change.state === 'open';
  };

  const visit = (key: string, path: string[]): PageView => {
    if (out[key]) return out[key];
    const page = byKey.get(key);
    const was = saved.get(key);
    const changed = !!changeOf(d, 'pages', key);
    const rule = ownRule(state, d, 'pages', key);
    const waits = !!rule?.from && new Date(rule.from).getTime() > now;
    const over = !!rule?.until && new Date(rule.until).getTime() <= now;
    const base = { changed, scheduled: !!(rule?.from || rule?.until) };
    const done = (view: Omit<PageView, 'changed' | 'scheduled'>): PageView => {
      const result = { ...base, ...view };
      if (path.length === 0) out[key] = result;
      return result;
    };
    if (!page || page.locked || path.includes(key)) return done({ open: true, source: null, by: null });
    if (page.module && page.module !== 'core' && !moduleOpen(page.module)) return done({ open: false, source: 'module', by: page.module });
    const above = was && !was.open && ['platform', 'type'].includes(was.reason ?? '') && was.reason !== state.scope;
    if (above && (was.reason === 'platform' || rule?.state !== 'open')) return done({ open: false, source: 'above', by: was.reason });
    if (rule?.state === 'closed' && !waits && !over) return done({ open: false, source: 'here', by: null });
    const next = [...path, key];
    for (const needed of [page.parent, ...page.requires]) {
      if (!needed) continue;
      const v = visit(needed, next);
      if (!v.open && v.source !== 'module') return done({ open: false, source: 'needs', by: needed });
    }
    for (const group of page.requires_any) {
      const views = group.map((k) => visit(k, next));
      if (views.every((v) => !v.open) && views.some((v) => v.source !== 'module')) return done({ open: false, source: 'needs', by: group[views.findIndex((v) => v.source !== 'module')] });
    }
    return done({ open: true, source: null, by: null });
  };

  for (const page of pages) visit(page.key, []);
  return out;
}

export function toChangeSet(d: Draft): ChangeSet {
  return {
    ...(Object.keys(d.changes).length && { changes: Object.values(d.changes) }),
    ...(Object.keys(d.labels).length && { labels: d.labels }),
    ...(Object.keys(d.order).length && { order: d.order }),
  };
}
