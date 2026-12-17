/**
 * Pure helpers that turn the dashboard summary into what the cards show. No imports besides types, so the node
 * test runner can load this file directly.
 */
import type { UpcomingSessionItem } from '../api/dashboard-api';

/** Shown on a KPI card whose section is not available to this account (absent ≠ zero). */
export const UNAVAILABLE_VALUE = '—';
export const UNAVAILABLE_HINT = 'غير متاح لحسابك';

export interface ScheduleItem {
  id: string;
  className: string;
  detail: string;
  time: string;
  status: 'scheduled' | 'in_progress';
}

/** Value for a KPI card: the number when the section is present, otherwise the "unavailable" dash. */
export function kpiValue<S>(section: S | undefined, pick: (s: S) => number): number | string {
  return section === undefined ? UNAVAILABLE_VALUE : pick(section);
}

export function toScheduleItems(items: UpcomingSessionItem[], formatTime: (iso: string | null) => string): ScheduleItem[] {
  return items.map((item) => ({
    id: item.id,
    className: item.class_name ?? item.title ?? '—',
    detail: [item.title, item.classroom_name].filter(Boolean).join(' • '),
    time: formatTime(item.starts_at),
    status: item.status,
  }));
}
