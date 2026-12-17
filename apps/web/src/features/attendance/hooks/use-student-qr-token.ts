'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { attendanceApi } from '../../../lib/attendance-api';
import type { StudentQrTokenData } from '../../../types';
import { useVisibleInterval } from '../../../hooks/use-visible-interval';
import { useLatestRequest } from '../../../hooks/use-latest-request';

/** Seconds assumed when the API sends no `expires_at`; also the retry delay after a failed refresh. */
const DEFAULT_TTL_SECONDS = 60;
/** Refresh this many seconds before the token expires. */
const REFRESH_LEAD_SECONDS = 3;

export interface StudentQrTokenState {
  data: StudentQrTokenData | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  setError: (message: string | null) => void;
  secondsRemaining: number;
  /** Manual refresh (shows the spinner). */
  refresh: () => void;
}

/**
 * The student's rotating attendance QR token (PERF-06): refreshed shortly before it expires, but only while
 * the tab is visible. When the tab becomes visible again the token is refreshed right away, so the code on
 * screen is never an expired one.
 */
export function useStudentQrToken(): StudentQrTokenState {
  const [data, setData] = useState<StudentQrTokenData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState(DEFAULT_TTL_SECONDS);
  const deadline = useRef(0);
  const inFlight = useRef(false);
  const begin = useLatestRequest();

  const fetchToken = useCallback(
    async (isManual = false) => {
      const isLatest = begin();
      inFlight.current = true;
      // Until the response arrives (or if it fails), the next automatic try is one TTL away.
      deadline.current = Date.now() + DEFAULT_TTL_SECONDS * 1000;
      if (isManual) setRefreshing(true);
      setError(null);
      try {
        const res = await attendanceApi.getStudentQr();
        if (!isLatest()) return;
        setData(res);
        const expiresIn = res.expires_at
          ? Math.max(0, Math.floor((new Date(res.expires_at).getTime() - Date.now()) / 1000))
          : 0;
        const ttl = expiresIn > 0 ? expiresIn : DEFAULT_TTL_SECONDS;
        deadline.current = Date.now() + ttl * 1000;
        setSecondsRemaining(ttl);
      } catch (err: unknown) {
        if (!isLatest()) return;
        const e = err as { response?: { data?: { message?: string } } };
        setError(e.response?.data?.message || 'ما قدرنا نحمّل كود الحضور.');
      } finally {
        if (isLatest()) {
          inFlight.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [begin],
  );

  useEffect(() => {
    void fetchToken();
  }, [fetchToken]);

  const tick = useCallback(() => {
    const left = Math.max(0, Math.round((deadline.current - Date.now()) / 1000));
    setSecondsRemaining(left);
    if (left <= REFRESH_LEAD_SECONDS && !inFlight.current) void fetchToken();
  }, [fetchToken]);

  useVisibleInterval(tick, 1000, {
    enabled: data !== null,
    onVisible: () => void fetchToken(),
  });

  return {
    data,
    loading,
    refreshing,
    error,
    setError,
    secondsRemaining,
    refresh: () => void fetchToken(true),
  };
}
