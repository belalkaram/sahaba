'use client';

import { useCallback, useMemo } from 'react';
import { useAuth } from '../context/auth-context';
import { pageAccess, pageLabel, type AccessContext } from '../lib/access';

const NONE: string[] = [];

function useAccessContext(): AccessContext {
  const { tenant, permissions, session } = useAuth();
  const modules = tenant?.modules ?? NONE;
  const access = session?.access;
  return useMemo(() => ({ modules, permissions, access }), [modules, permissions, access]);
}

/**
 * Answers "is this page open to the signed-in person?" (service, closure, hidden, permission): the rule of the menu and
 * of PageGuard, for shortcuts and cards. A shortcut to a closed page is a dead end.
 */
export function useOpenPage(): (page: string) => boolean {
  const ctx = useAccessContext();
  return useCallback((page: string) => pageAccess(page, ctx).open, [ctx]);
}

/** The page's name in this account's menu. */
export function usePageLabel(page: string): string {
  return pageLabel(page, useAccessContext().access);
}
