'use client';

import { useCallback, useEffect, useState } from 'react';
import { adminApi } from '../../../lib/admin-api';
import { ApiError } from '../../../lib/api-client';
import { useLatestRequest } from '../../../hooks/use-latest-request';

/** Row of `GET /students?without_parent=1` as the users page shows it. */
export interface UnlinkedStudent {
  id: string;
  student_code: string;
  grade_level?: string | null;
  user?: { name?: string | null; phone?: string | null } | null;
}

export interface UnlinkedStudentsState {
  students: UnlinkedStudent[];
  loading: boolean;
  /** 403 is reported separately from other failures; never shown as "no students". */
  error: 'forbidden' | 'failed' | null;
  reload: () => Promise<void>;
}

/**
 * Students without a linked parent (OD-33). Loaded once on mount — it does not depend on the users-page
 * filters or search (PERF-06) — and reloaded explicitly after a link/unlink. `enabled: false` (a content
 * creator, who has no parents) skips the request.
 */
export function useUnlinkedStudents(enabled = true): UnlinkedStudentsState {
  const [students, setStudents] = useState<UnlinkedStudent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<UnlinkedStudentsState['error']>(null);
  const begin = useLatestRequest();

  const reload = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      return;
    }
    const isLatest = begin();
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getStudentsWithoutParent();
      if (!isLatest()) return;
      setStudents((res.students ?? []) as UnlinkedStudent[]);
    } catch (err) {
      if (!isLatest()) return;
      setError(err instanceof ApiError && err.status === 403 ? 'forbidden' : 'failed');
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [begin, enabled]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { students, loading, error, reload };
}
