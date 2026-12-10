'use client';

import { useEffect, useLayoutEffect, type DependencyList, type RefObject } from 'react';

/**
 * On-demand motion (PERF-05). The same motion system as ./index, but GSAP is fetched as its own
 * chunk instead of landing in the importer's bundle — for components whose content is already
 * visible without animation (public pages, landing). This file must never import ./index or
 * `gsap` statically (types only), or the point is lost.
 */

export type Motion = typeof import('./index');

let loaded: Motion | null = null;
let pending: Promise<Motion> | null = null;

/** Loads the motion module once; later calls share the same request. A failed load can retry. */
export function loadMotion(): Promise<Motion> {
  if (loaded) return Promise.resolve(loaded);
  pending ??= import('./index').then(
    (m) => (loaded = m),
    (error: unknown) => {
      pending = null;
      throw error;
    },
  );
  return pending;
}

/** The motion module if it has already loaded, else null. Lets callers animate synchronously. */
export function loadedMotion(): Motion | null {
  return loaded;
}

const useIsomorphicLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect;

/**
 * Starts loading GSAP after mount, so the first user-triggered animation (a tab switch) finds it
 * ready and runs synchronously. Failure is ignored: callers fall back to no animation.
 */
export function usePreloadMotion() {
  useEffect(() => {
    loadMotion().catch(() => {});
  }, []);
}

/**
 * Lazy counterpart of `useGSAP`: runs `setup` inside a gsap.context scoped to `scope`, reverted
 * when the dependencies change or the component unmounts. Once GSAP is loaded (normally right
 * after the first mount) it runs before paint like useGSAP does; until then it runs as soon as
 * the chunk arrives. Motion is an enhancement: if the chunk cannot load, nothing animates and the
 * content simply stays as rendered.
 */
export function useLazyMotion(
  setup: (motion: Motion) => void,
  { scope, dependencies = [] }: { scope?: RefObject<Element | null>; dependencies?: DependencyList } = {},
) {
  useIsomorphicLayoutEffect(() => {
    let cancelled = false;
    let ctx: { revert(): void } | undefined;
    const run = (motion: Motion) => {
      ctx = motion.gsap.context(() => setup(motion), scope?.current ?? undefined);
    };

    const ready = loadedMotion();
    if (ready) run(ready);
    else
      loadMotion().then(
        (motion) => {
          if (!cancelled) run(motion);
        },
        () => {
          // Enhancement only (see above): the content is already shown without motion.
        },
      );

    return () => {
      cancelled = true;
      ctx?.revert();
    };
    // `setup` is a fresh closure every render; the caller's dependencies decide when it re-runs.
  }, dependencies);
}
