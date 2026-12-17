'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { notificationApi, type AppNotification } from '../../../lib/notification-api';
import { useVisibleInterval } from '../../../hooks/use-visible-interval';
import { useLatestRequest } from '../../../hooks/use-latest-request';

const POLL_MS = 60_000;
const LATEST_LIMIT = 10;
/** After this many consecutive failures the poll stops until the user opens the bell again. */
const MAX_FAILURES = 3;

export interface NotificationBellState {
  items: AppNotification[];
  unread: number;
  /** The latest list could not be loaded (shown inside the open menu). */
  failed: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  markAllAsRead: () => Promise<void>;
}

/**
 * Bell data (PERF-06): the closed bell polls only `GET /notifications/unread-count` every 60 s while the tab
 * is visible (paused when hidden, refreshed when visible again). The latest list is loaded only when the bell
 * is opened, and reloaded when it is opened again or the count changes while it is open.
 */
export function useNotificationBell(enabled: boolean): NotificationBellState {
  const [items, setItems] = useState<AppNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const failCount = useRef(0);
  /** Unread count at the time the shown list was loaded; null = list not loaded yet. */
  const listLoadedAt = useRef<number | null>(null);
  const beginCount = useLatestRequest();
  const beginList = useLatestRequest();

  const refreshCount = useCallback(async () => {
    if (!enabled || failCount.current >= MAX_FAILURES) return; // avoid request spam while the server is unreachable
    const isLatest = beginCount();
    try {
      const count = await notificationApi.getUnreadCount();
      if (!isLatest()) return;
      setUnread(count);
      failCount.current = 0;
    } catch {
      if (!isLatest()) return;
      failCount.current += 1;
    }
  }, [enabled, beginCount]);

  const loadList = useCallback(async () => {
    if (!enabled) return;
    const isLatest = beginList();
    try {
      const res = await notificationApi.getNotifications(1);
      if (!isLatest()) return;
      setItems(res.notifications.slice(0, LATEST_LIMIT));
      setUnread(res.meta.unread_count);
      listLoadedAt.current = res.meta.unread_count;
      setFailed(false);
      failCount.current = 0;
    } catch {
      if (!isLatest()) return;
      failCount.current += 1;
      setFailed(true);
    }
  }, [enabled, beginList]);

  useEffect(() => {
    if (enabled) void refreshCount();
  }, [enabled, refreshCount]);

  useVisibleInterval(() => void refreshCount(), POLL_MS, { enabled });

  // While open: a count that differs from the one the list was loaded with means new (or read) notifications.
  useEffect(() => {
    if (open && listLoadedAt.current !== null && unread !== listLoadedAt.current) void loadList();
  }, [open, unread, loadList]);

  const toggle = useCallback(() => {
    if (!open) {
      failCount.current = 0;
      void loadList();
    }
    setOpen(!open);
  }, [open, loadList]);

  const markAllAsRead = useCallback(async () => {
    await notificationApi.markAllAsRead();
    failCount.current = 0;
    await loadList();
  }, [loadList]);

  return { items, unread, failed, open, setOpen, toggle, markAllAsRead };
}
