'use client';

import { useCallback, useEffect, useState } from 'react';

/** Loads one follow-up list on mount; `load` must be a stable function. */
export function useFollowUp<T>(load: () => Promise<T>): { data: T | null; failed: boolean; retry: () => void } {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);

  const run = useCallback(() => {
    setFailed(false);
    load().then(setData).catch(() => setFailed(true));
  }, [load]);
  useEffect(run, [run]);

  return { data, failed, retry: run };
}
