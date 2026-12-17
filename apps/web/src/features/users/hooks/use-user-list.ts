'use client';

import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { adminApi, type UserSummary } from '../../../lib/admin-api';
import type { ApiMeta } from '../../../lib/api-client';
import { useLatestRequest } from '../../../hooks/use-latest-request';

export interface UserListFilters {
  persona?: string;
  status?: string;
  /** Already debounced by the caller (e.g. `SearchInput`). */
  search?: string;
  page: number;
}

export interface UserListState {
  users: UserSummary[];
  /** For optimistic row updates (e.g. suspend/activate). */
  setUsers: Dispatch<SetStateAction<UserSummary[]>>;
  meta: ApiMeta | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/**
 * One page of tenant users for the admin users page (PERF-06): one request per filter/page/debounced-search
 * change, and an older response never overwrites a newer one. `enabled: false` skips loading (another tab).
 */
export function useUserList(filters: UserListFilters, enabled = true, errorFallback = 'ما قدرنا نحمّل المستخدمين'): UserListState {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [meta, setMeta] = useState<ApiMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const begin = useLatestRequest();
  const { persona, status, search, page } = filters;

  const reload = useCallback(async () => {
    if (!enabled) return;
    const isLatest = begin();
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getUsers({ persona, status, search: search?.trim() || undefined, page });
      if (!isLatest()) return;
      setUsers(res.users);
      setMeta(res.meta);
    } catch (err: unknown) {
      if (!isLatest()) return;
      setError(err instanceof Error ? err.message : errorFallback);
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [enabled, begin, persona, status, search, page, errorFallback]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { users, setUsers, meta, loading, error, reload };
}
