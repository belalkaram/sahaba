'use client';

import React from 'react';
import Link from 'next/link';
import { Card } from '../../components/ui/card';
import { useAuth } from '../../context/auth-context';
import { useOpenPage } from '../../hooks/use-page-access';

export interface Shortcut {
  id: string;
  /** The page's key in the access registry: a closed page has no shortcut. */
  page: string;
  href: string;
  title: string;
  hint: string;
  icon: React.ReactNode;
  /** Also needed: the permission of the action itself (seeing the subjects is not adding one). */
  permission?: string;
}

/** Shortcuts to the pages this account can open. Nothing open → nothing on the page. */
export function ShortcutsCard({ title, items }: { title: string; items: Shortcut[] }) {
  const { permissions } = useAuth();
  const isOpen = useOpenPage();
  const shown = items.filter((i) => isOpen(i.page) && (!i.permission || i.permission in permissions));
  if (shown.length === 0) return null;

  return (
    <Card padding="sm" className="space-y-3">
      <h2 className="text-base font-bold text-fg">{title}</h2>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {shown.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              className="flex h-full flex-col gap-2 rounded-md border border-border bg-surface-sunken p-3 transition-colors hover:border-primary/40 hover:bg-surface-raised sm:flex-row sm:items-center"
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-sm bg-primary-subtle text-primary">{item.icon}</span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-fg">{item.title}</span>
                <span className="mt-0.5 block text-xs text-fg-muted">{item.hint}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
