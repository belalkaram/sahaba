'use client';

import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders a dialog at the end of the body. Needed for a dialog that belongs to a card or to another dialog: a glass
 * surface has a backdrop filter, which traps `position: fixed` children inside it.
 */
export function OverlayPortal({ children }: { children: ReactNode }) {
  return typeof document === 'undefined' ? null : createPortal(children, document.body);
}
