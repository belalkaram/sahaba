/**
 * DAC-8: the web side of the access model. One place answers "may this person open this page, and if not, why?" from
 * the generated page registry and `/auth/me`. The API refuses on its own (access.gate, tenant.can); this decides what
 * is drawn. Nothing here reads a role's name or a tenant's type.
 */

import { ACCESS_PAGES, type AccessPage, type AccessPortal } from '../config/access-registry.generated.ts';
import type { PermissionsMap } from '../types/auth';

export interface ClosedPage {
  reason?: string;
  message?: string | null;
  /** ISO time the closure ends, when it is scheduled. */
  until?: string | null;
}

/** `access` in `/auth/me` (AccessPayload). */
export interface SessionAccess {
  version: string;
  closed: Record<string, ClosedPage>;
  hidden: string[];
  /** Permissions the platform closed for this tenant; nobody in it can hold them. */
  ceiling?: string[];
  labels: Record<string, string>;
  order: Record<string, number>;
}

export interface AccessContext {
  modules: string[];
  permissions: PermissionsMap | Record<string, string>;
  access?: SessionAccess | null;
}

export type PageAccess =
  | { open: true }
  | { open: false; reason: 'closed' | 'module' | 'hidden' | 'permission' | 'unknown'; page?: string; message?: string | null; until?: string | null };

const OPEN: PageAccess = { open: true };

export function pageAccess(key: string, ctx: AccessContext): PageAccess {
  const page = ACCESS_PAGES[key];
  if (!page) return { open: false, reason: 'unknown' };
  if (!page.locked) {
    const closed = ctx.access?.closed[key];
    if (closed && closed.reason !== 'module') return { open: false, reason: 'closed', page: key, message: closed.message, until: closed.until };
    if (closed) return { open: false, reason: 'module', page: key, message: closed.message, until: closed.until };
  }
  const isPlatform = page.portals.includes('platform');
  if (!isPlatform && page.module && page.module !== 'core' && !ctx.modules.includes(page.module)) return { open: false, reason: 'module', page: key };
  if (page.anyModule && !page.anyModule.some((m) => ctx.modules.includes(m))) return { open: false, reason: 'module', page: key };
  if (!page.locked) {
    for (let k: string | undefined = key; k; k = ACCESS_PAGES[k]?.parent) {
      if (ctx.access?.hidden.includes(k)) return { open: false, reason: 'hidden', page: k };
    }
  }
  if (page.view && !page.view.some((p) => p in ctx.permissions)) return { open: false, reason: 'permission', page: key };
  return OPEN;
}

/** Registry paths as matchers, the most specific first: `/teacher/courses/new` wins over `/teacher/courses/[id]`. */
const ROUTES = Object.entries(ACCESS_PAGES)
  .map(([key, page]) => ({
    key,
    pattern: new RegExp(`^${page.path.replace(/\/$/, '').replace(/\[[^\]]+\]/g, '[^/]+')}/?$`),
    dynamic: (page.path.match(/\[/g) ?? []).length,
  }))
  .sort((a, b) => a.dynamic - b.dynamic);

export function pageForPath(pathname: string): string | null {
  return ROUTES.find((r) => r.pattern.test(pathname))?.key ?? null;
}

export function pageLabel(key: string, access?: SessionAccess | null): string {
  return access?.labels[key] ?? ACCESS_PAGES[key]?.label ?? key;
}

/** Why a page is not there, in the words an owner or manager needs. */
export function explainPage(key: string, ctx: AccessContext, permissionLabel: (name: string) => string = (n) => n): string {
  const state = pageAccess(key, ctx);
  if (state.open) return 'الصفحة مفتوحة له وتظهر عنده.';
  const other = state.page && state.page !== key ? ` (بسبب «${pageLabel(state.page, ctx.access)}»)` : '';
  switch (state.reason) {
    case 'closed':
      return `إدارة المنصة قافلة هذي الصفحة حالياً${state.until ? `، وترجع ${new Date(state.until).toLocaleString('ar-EG')}` : ''}.`;
    case 'module':
      return 'الخدمة اللي فيها هذي الصفحة مو مفعّلة عند المؤسسة.';
    case 'hidden':
      return `الصفحة مخفية عنه في دوره أو في صلاحياته الخاصة${other}.`;
    case 'permission':
      return `ينقصه واحدة من هذي الصلاحيات: ${(ACCESS_PAGES[key].view ?? []).map(permissionLabel).join('، أو ')}.`;
    default:
      return 'هذي الصفحة مو مسجّلة.';
  }
}

export function pagesOf(...portals: AccessPortal[]): [string, AccessPage][] {
  return Object.entries(ACCESS_PAGES).filter(([, p]) => p.portals.some((x) => portals.includes(x)));
}
