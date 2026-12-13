'use client';

import React, { useEffect, useState } from 'react';
import { apiClient } from '../../lib/api-client';

type State =
  | { kind: 'loading' }
  | { kind: 'image'; url: string }
  | { kind: 'not-image' }
  | { kind: 'error' };

/**
 * An image behind an authorised API endpoint (e.g. a payment proof). It is fetched with the bearer token and
 * shown from an object URL, because an <img src> cannot send the token. A file that is not an image (a PDF
 * receipt) shows `fallback` instead.
 */
export function ProtectedImage({
  url,
  alt,
  className,
  fallback = null,
}: {
  url: string;
  alt: string;
  className?: string;
  fallback?: React.ReactNode;
}) {
  const [state, setState] = useState<State>({ kind: 'loading' });

  useEffect(() => {
    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ kind: 'loading' });
    apiClient
      .blob(url)
      .then((blob) => {
        if (cancelled) return;
        if (!blob.type.startsWith('image/')) {
          setState({ kind: 'not-image' });
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setState({ kind: 'image', url: objectUrl });
      })
      .catch(() => !cancelled && setState({ kind: 'error' }));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url]);

  if (state.kind === 'loading') {
    return <div className="h-40 animate-pulse rounded-lg bg-surface-muted" aria-busy="true" aria-label="جارٍ تحميل الصورة" />;
  }
  if (state.kind === 'error') {
    return <p className="rounded-md border border-border bg-surface-muted p-3 text-sm text-fg-muted">تعذّر تحميل الملف.</p>;
  }
  if (state.kind === 'not-image') {
    return <>{fallback}</>;
  }
  // eslint-disable-next-line @next/next/no-img-element -- blob: URL of an authorised private file
  return <img src={state.url} alt={alt} className={className} />;
}
