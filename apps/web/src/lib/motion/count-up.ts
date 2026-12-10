'use client';

import { useRef } from 'react';
import { useLazyMotion } from './lazy';
import { formatNumber } from '../format';

/**
 * Counts a number up from 0 into the returned span ref, formatted with Arabic digits. The span
 * renders the final value itself, so it is correct before (or without) GSAP; the motion chunk is
 * loaded on demand (./lazy), keeping GSAP out of the bundle of pages that only show numbers.
 */
export function useCountUp(value: number | null | undefined, format: (n: number) => string = (n) => formatNumber(n)) {
  const ref = useRef<HTMLSpanElement>(null);
  useLazyMotion(
    ({ gsap, MOTION, prefersReducedMotion }) => {
      const el = ref.current;
      if (!el || value === null || value === undefined || Number.isNaN(value)) return;
      if (prefersReducedMotion() || value === 0) {
        el.textContent = format(value);
        return;
      }
      const state = { n: 0 };
      gsap.to(state, {
        n: value,
        duration: MOTION.duration.count,
        ease: 'power2.out',
        onUpdate: () => {
          el.textContent = format(Number.isInteger(value) ? Math.round(state.n) : Math.round(state.n * 10) / 10);
        },
      });
    },
    { dependencies: [value] },
  );
  return ref;
}
