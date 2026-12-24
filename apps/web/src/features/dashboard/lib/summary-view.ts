/**
 * Pure helpers that turn the dashboard summary into what the cards show. No imports besides types, so the node
 * test runner can load this file directly.
 */
import type { UpcomingMeetingItem, UpcomingSessionItem } from '../api/dashboard-api';

/** Shown in a card whose section is not available to this account (absent ≠ zero). */
export const UNAVAILABLE_HINT = 'غير متاح لحسابك';

export interface AgendaItem {
  id: string;
  kind: 'session' | 'live';
  title: string;
  detail: string;
  startsAt: string | null;
  running: boolean;
}

export interface Agenda {
  /** Running now or starting today, soonest first. */
  today: AgendaItem[];
  /** The first one after today, for a day with nothing in it. */
  next: AgendaItem | null;
}

/** Sessions and live classes in one list. `null` when the account may see neither (absent ≠ an empty day). */
export function toAgenda(
  sessions: UpcomingSessionItem[] | undefined,
  meetings: UpcomingMeetingItem[] | undefined,
  now: Date = new Date(),
): Agenda | null {
  if (!sessions && !meetings) return null;
  const items: AgendaItem[] = [
    ...(sessions ?? []).map((s): AgendaItem => ({
      id: s.id, kind: 'session', title: s.class_name ?? s.title ?? '—',
      detail: [s.class_name ? s.title : null, s.classroom_name].filter(Boolean).join(' • '),
      startsAt: s.starts_at, running: s.status === 'in_progress',
    })),
    ...(meetings ?? []).map((m): AgendaItem => ({
      id: m.id, kind: 'live', title: m.title, detail: m.course_title ?? '',
      startsAt: m.starts_at, running: m.status === 'in_progress',
    })),
  ].sort((a, b) => Number(b.running) - Number(a.running) || (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
  const isToday = (item: AgendaItem) =>
    item.running || (item.startsAt !== null && new Date(item.startsAt).toDateString() === now.toDateString());
  return {
    today: items.filter(isToday),
    next: items.find((i) => !isToday(i) && i.startsAt !== null && new Date(i.startsAt) > now) ?? null,
  };
}
