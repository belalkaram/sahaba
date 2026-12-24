'use client';

import { useAuth } from '../../../context/auth-context';
import { pageAccess, type PageAccess } from '../../../lib/access';

/** What the signed-in manager may give (null = everything), and which pages the tenant has open now. */
export function useGrantLimits() {
  const { permissions, session, tenant } = useAuth();
  const isOwner = session?.roles.some((r) => r.name === 'owner') ?? false;
  const modules = tenant?.modules ?? [];
  const pageNote = (page: string): string | null => {
    // Asked with every permission it needs: only the tenant's side (service off, page closed) is left to say no.
    const state: PageAccess = pageAccess(page, { modules, permissions: ALL, access: session?.access && { ...session.access, hidden: [] } });
    return state.open ? null : state.reason === 'module' ? 'الخدمة مو مفعّلة' : state.reason === 'closed' ? 'مقفولة من المنصة' : null;
  };
  return { limit: isOwner ? null : permissions, pageNote };
}

const ALL = new Proxy({} as Record<string, string>, { has: () => true, get: () => 'tenant' });
