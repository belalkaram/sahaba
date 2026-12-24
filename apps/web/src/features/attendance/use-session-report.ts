'use client';

import { useCallback, useEffect, useState } from 'react';
import { attendanceApi, type SessionReportData } from '../../lib/attendance-api';
import { apiMessage } from '../../lib/api-message';
import { useLatestRequest } from '../../hooks/use-latest-request';

/** One session with its roster and counters. `reload` keeps the last answer on screen while the new one loads. */
export function useSessionReport(sessionId: string | null | undefined) {
  const [state, setState] = useState<{ id: string; report: SessionReportData | null; error: string | null } | null>(null);
  const begin = useLatestRequest();

  const reload = useCallback(async () => {
    if (!sessionId) return;
    const isLatest = begin();
    try {
      const report = await attendanceApi.getSessionReport(sessionId);
      if (isLatest()) setState({ id: sessionId, report, error: null });
    } catch (err) {
      if (isLatest()) setState((prev) => ({ id: sessionId, report: prev?.id === sessionId ? prev.report : null, error: apiMessage(err, 'ما قدرنا نحمّل بيانات الحصة.') }));
    }
  }, [sessionId, begin]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const current = state && state.id === sessionId ? state : null;
  return { report: current?.report ?? null, error: current?.error ?? null, reload };
}
