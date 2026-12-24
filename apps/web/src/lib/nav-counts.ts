/**
 * Waiting work shown on the menu: payments to review, work to grade, registration requests. One shared copy, filled by
 * whichever summary request ran last, so opening a dashboard never asks for the same numbers twice.
 */
import type { NavCounts } from '../config/navigation-registry';
import type { DashboardSectionKey, DashboardSections } from '../features/dashboard/api/dashboard-api';

/** Summary section → the page its count belongs to. */
const COUNTED = { payments: 'staff.payments', grading: 'staff.grading', registrations: 'staff.registrations' } as const;
export const COUNTED_SECTIONS = Object.keys(COUNTED) as (keyof typeof COUNTED)[];
const FRESH_MS = 120_000;

let owner: string | null = null;
let askedAt = 0;
let counts: NavCounts = {};
const listeners = new Set<() => void>();

const set = (next: NavCounts) => {
  counts = next;
  listeners.forEach((l) => l());
};

export const navCounts = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get: () => counts,

  /** Another account on the same device never sees the previous one's numbers. */
  belongTo(id: string) {
    if (owner !== null && owner !== id) {
      askedAt = 0;
      set({});
    }
    owner = id;
  },

  /** A summary request with these sections is on its way. */
  asked(sections: readonly DashboardSectionKey[]) {
    if (COUNTED_SECTIONS.every((s) => sections.includes(s))) askedAt = Date.now();
  },
  failed() {
    askedAt = 0;
  },
  isFresh: () => Date.now() - askedAt < FRESH_MS,

  received(sections: DashboardSections) {
    const next = { ...counts };
    for (const key of COUNTED_SECTIONS) {
      const section = sections[key];
      if (section) next[COUNTED[key]] = section.pending_count;
    }
    set(next);
  },
};

/** The counted sections whose page is open to this person. */
export function countedFor(pages: string[]): DashboardSectionKey[] {
  return COUNTED_SECTIONS.filter((s) => pages.includes(COUNTED[s]));
}
