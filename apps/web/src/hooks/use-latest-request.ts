'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Guards against out-of-order responses (PERF-06): when a newer request starts, or the component
 * unmounts, the older one is reported as stale and its result must be ignored.
 *
 *   const begin = useLatestRequest();
 *   const isLatest = begin();
 *   const res = await api.list(filters);
 *   if (!isLatest()) return;   // a newer search already started
 *   setItems(res);
 *
 * (`usePagedList` has the same guard built in; use this for lists it does not cover.)
 */
export function useLatestRequest(): () => () => boolean {
  const generation = useRef(0);

  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );

  return useCallback(() => {
    const mine = ++generation.current;
    return () => mine === generation.current;
  }, []);
}
