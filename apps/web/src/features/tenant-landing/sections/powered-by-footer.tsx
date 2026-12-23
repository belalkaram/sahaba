/**
 * TL-3 (ADR-007): Mandatory platform attribution footer.
 *
 * SECURITY INVARIANT: This component is rendered by the layout server-side, OUTSIDE
 * any template scope. No template can hide, override, or reorder it. The
 * «مدعوم بمنصة سحابة» text is an unconditional part of every public academy page.
 *
 * Not a client component — no 'use client', no hooks, no dynamic import.
 */
import React from 'react';
import Link from 'next/link';
import { buttonClasses } from '../../../components/ui/button-styles';
import { BRAND } from '../../../config/brand';

interface Props {
  academyName: string;
  /** Set when the academy's parent portal is open (ADR-013). */
  parentLoginHref?: string;
}

/** Platform attribution footer — always rendered by the layout, never by template code. */
export function PoweredByFooter({ academyName, parentLoginHref }: Props) {
  return (
    <footer className="border-t border-border bg-surface">
      <div className="mx-auto flex max-w-[var(--content-max)] flex-col items-center justify-between gap-2 px-4 py-6 text-center text-sm text-fg-muted sm:flex-row sm:px-6 sm:text-start">
        <p className="break-words">
          © {new Date().getFullYear()} {academyName}
        </p>
        {parentLoginHref && (
          <Link href={parentLoginHref} className={buttonClasses('secondary', 'md')}>
            بوابة ولي الأمر
          </Link>
        )}
        <p>
          مدعوم بمنصة{' '}
          <Link
            href="/"
            className="font-semibold text-primary underline underline-offset-2"
          >
            {BRAND.nameAr}
          </Link>
        </p>
      </div>
    </footer>
  );
}
