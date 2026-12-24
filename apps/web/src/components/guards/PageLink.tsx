'use client';

import type { ComponentProps } from 'react';
import Link from 'next/link';
import { useOpenPage } from '../../hooks/use-page-access';

export interface PageLinkProps extends ComponentProps<typeof Link> {
  /** The page's key in the access registry. */
  page: string;
  /** Shown as plain text instead of nothing when the page is closed (e.g. a list row). */
  keepText?: boolean;
}

/** A link that exists only while its page is open to the account: no shortcut leads to a closed page. */
export function PageLink({ page, keepText = false, children, className, ...link }: PageLinkProps) {
  const open = useOpenPage()(page);
  if (open) return <Link className={className} {...link}>{children}</Link>;
  return keepText ? <div className={className}>{children}</div> : null;
}
