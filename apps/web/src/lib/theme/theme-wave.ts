/**
 * Theme switch as a water-like wave: the new theme spreads from the toggle button behind a soft,
 * rippled edge, so colours change gradually across the page. The ripple shape is the mask on
 * `.theme-wave::view-transition-new(root)` in globals.css; here it only grows.
 */
export interface WaveOrigin {
  x: number;
  y: number;
}

const DURATION_MS = 2000;

export function spreadFrom(root: HTMLElement, { x, y }: WaveOrigin) {
  const reach = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));
  // The mask is solid only out to a quarter of its width, so this covers the farthest corner.
  const size = reach * 4.2;
  root.animate(
    {
      maskSize: ['0px 0px', `${size}px ${size}px`],
      maskPosition: [`${x}px ${y}px`, `${x - size / 2}px ${y - size / 2}px`],
    },
    { duration: DURATION_MS, easing: 'cubic-bezier(0.45, 0.05, 0.35, 1)', fill: 'both', pseudoElement: '::view-transition-new(root)' },
  );
}
