'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { platformApi, type PlatformPaymentItem, type PlatformPaymentMetrics } from '../../../lib/platform-api';
import { useLatestRequest } from '../../../hooks/use-latest-request';

const PER_PAGE = 25;

export interface PlatformPaymentFilters {
  tenantId?: string;
  status?: string;
  periodMonth?: string;
  /** Already debounced by the caller (e.g. `SearchInput`). */
  search?: string;
  page: number;
}

export interface PlatformPaymentsState {
  payments: PlatformPaymentItem[];
  metrics: PlatformPaymentMetrics | null;
  totalPages: number;
  loading: boolean;
  reload: () => Promise<void>;
}

/**
 * One page of cross-tenant payment requests for the platform payments page (PERF-06): one request per
 * filter/page/debounced-search change (the tenant list is loaded separately, once), and an older response
 * never overwrites a newer one. `onError` runs for every failed load.
 */
export function usePlatformPayments(filters: PlatformPaymentFilters, onError: () => void): PlatformPaymentsState {
  const [payments, setPayments] = useState<PlatformPaymentItem[]>([]);
  const [metrics, setMetrics] = useState<PlatformPaymentMetrics | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const begin = useLatestRequest();
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onErrorRef.current = onError;
  });
  const { tenantId, status, periodMonth, search, page } = filters;

  const reload = useCallback(async () => {
    const isLatest = begin();
    setLoading(true);
    try {
      const res = await platformApi.getPayments({
        tenant_id: tenantId,
        status,
        period_month: periodMonth,
        search: search?.trim() || undefined,
        page,
        per_page: PER_PAGE,
      });
      if (!isLatest()) return;
      setPayments(res.payment_requests);
      setMetrics(res.metrics);
      setTotalPages(res.pagination.last_page);
    } catch {
      if (isLatest()) onErrorRef.current();
    } finally {
      if (isLatest()) setLoading(false);
    }
  }, [begin, tenantId, status, periodMonth, search, page]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { payments, metrics, totalPages, loading, reload };
}
