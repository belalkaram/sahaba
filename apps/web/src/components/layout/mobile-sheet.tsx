'use client';

import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/cn';

/**
 * Mobile navigation sheet (the "menu" button in the top bar and "المزيد" in the bottom bar).
 *
 * - Always mounted, opened with CSS transforms: no mount + JS animation on every open, so no lag.
 * - The glass (blur + near-opaque background) sits on the non-scrolling frame; only the inner list
 *   scrolls. Before, the blur layer scrolled away with the content and the page showed through.
 * - Title and close (X) stay pinned at the top; a second close button sits at the bottom, within
 *   thumb reach. The page behind does not scroll while the sheet is open.
 * - A render error inside the sheet shows a fallback with a close button instead of breaking the page.
 */
export function MobileSheet({
  open,
  title,
  onClose,
  footer,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    // The app shell scrolls itself (data-app-scroll), not the body: lock that container.
    const scroller = appScroller();
    const { overflow } = scroller.style;
    scroller.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      scroller.style.overflow = overflow;
      previous?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);

  return (
    <div className={cn('fixed inset-0 z-[60] md:hidden', !open && 'pointer-events-none')} aria-hidden={!open} inert={!open}>
      <div
        className={cn(
          'absolute inset-0 bg-surface-overlay transition-opacity duration-300 motion-reduce:transition-none',
          open ? 'opacity-100' : 'opacity-0',
        )}
        onClick={onClose}
        aria-hidden
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          'glass-menu absolute inset-x-2 bottom-2 flex max-h-[min(78dvh,640px)] flex-col overflow-hidden rounded-[28px]',
          'mb-[env(safe-area-inset-bottom)] transition-[transform,opacity] duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform motion-reduce:transition-none',
          open ? 'translate-y-0 opacity-100' : 'translate-y-[calc(100%+1rem)] opacity-0',
        )}
      >
        <div className="shrink-0 border-b border-border-subtle px-3 pb-2 pt-2">
          <div className="mx-auto mb-2 h-1 w-10 rounded-full bg-border-strong" aria-hidden />
          <div className="flex items-center justify-between px-2">
            <span className="truncate text-sm font-semibold text-fg">{title}</span>
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-fg-muted transition-colors hover:bg-surface-muted hover:text-fg"
              aria-label="إغلاق القائمة"
            >
              <X size={20} aria-hidden />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3">
          <SheetBoundary onClose={onClose}>{children}</SheetBoundary>
        </div>
        <div className="shrink-0 space-y-2 border-t border-border-subtle px-3 pb-3 pt-3">
          {footer}
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-surface-muted text-sm font-semibold text-fg transition-colors hover:bg-surface-raised"
          >
            <X size={16} aria-hidden />
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}

class SheetBoundary extends React.Component<{ onClose: () => void; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('Mobile navigation failed to render', error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="space-y-3 px-2 py-6 text-center text-sm text-fg-muted">
        <p>ما قدرنا نعرض القائمة.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="rounded-full bg-primary-subtle px-4 py-2 font-semibold text-primary-subtle-fg"
        >
          حدّث الصفحة
        </button>
      </div>
    );
  }
}

/** The app shell's own scroller when it actually scrolls (mouse devices), else the body. */
function appScroller(): HTMLElement {
  const el = document.querySelector<HTMLElement>('[data-app-scroll]');
  return el && getComputedStyle(el).overflowY === 'auto' ? el : document.body;
}
