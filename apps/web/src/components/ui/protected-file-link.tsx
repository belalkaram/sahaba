'use client';

import React, { useState } from 'react';
import { openProtectedFile } from '../../lib/protected-file';
import { useToast } from './toast';

/**
 * A link-styled button for a file behind an authorised API endpoint (see lib/protected-file.ts).
 * Pass `filename` to download the file instead of opening it in a new tab.
 */
export function ProtectedFileLink({
  url,
  filename,
  className,
  children,
}: {
  url: string;
  filename?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const open = async () => {
    setBusy(true);
    try {
      await openProtectedFile(url, filename);
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نفتح الملف');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" onClick={open} disabled={busy} aria-busy={busy} className={className}>
      {children}
    </button>
  );
}
