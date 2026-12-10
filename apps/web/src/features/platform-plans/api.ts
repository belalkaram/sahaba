import { apiClient } from '../../lib/api-client';
import { getPlatformToken } from '../../lib/platform-api';

export type PlatformBillingCycle = 'monthly' | 'lifetime';
export type TenantPlanStatus = 'active' | 'past_due' | 'cancelled';
export type PlatformInvoiceStatus = 'pending' | 'submitted' | 'paid' | 'void';

export interface TenantPlanRecord {
  id: string;
  tenant_id: string;
  billing_cycle: PlatformBillingCycle;
  amount: number | string;
  currency: string;
  grace_days: number;
  starts_at: string;
  next_due_at: string | null;
  status: TenantPlanStatus;
  notes?: string | null;
}

export interface PlatformInvoiceRecord {
  id: string;
  tenant_id: string;
  tenant_plan_id?: string | null;
  period_start: string;
  period_end: string | null;
  amount: number | string;
  currency: string;
  due_at: string;
  status: PlatformInvoiceStatus;
  proof_path?: string | null;
  reference?: string | null;
  submitted_at?: string | null;
  paid_at?: string | null;
  review_note?: string | null;
  tenant?: { id: string; name: string; slug: string; type: string };
}

export interface TenantWithPlanRow {
  id: string;
  name: string;
  slug: string;
  type: string;
  status: string;
  seat_quota: number;
  plan: TenantPlanRecord | null;
  open_invoices: number;
}

function platformOpts(): { headers: Record<string, string>; skipUnauthorizedHandler: true } {
  const token = getPlatformToken();
  return {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    skipUnauthorizedHandler: true,
  };
}

export const platformPlansApi = {
  async listPlans(params?: { search?: string; type?: string; page?: number }): Promise<{
    tenants: TenantWithPlanRow[];
    page: number;
    lastPage: number;
    total: number;
  }> {
    const res = await apiClient.get<{ tenants: TenantWithPlanRow[] }>('/platform/plans', {
      ...platformOpts(),
      params: { ...params, per_page: 20 },
    });
    const p = res.meta.pagination;
    return {
      tenants: res.data.tenants,
      page: p?.page ?? 1,
      lastPage: p?.last_page ?? 1,
      total: p?.total ?? res.data.tenants.length,
    };
  },

  async setTenantPlan(
    tenantId: string,
    payload: {
      billing_cycle: PlatformBillingCycle;
      amount: number;
      currency?: string;
      grace_days?: number;
      starts_at?: string;
      notes?: string;
    },
  ): Promise<{ plan: TenantPlanRecord; invoices: PlatformInvoiceRecord[] }> {
    return (
      await apiClient.put<{ plan: TenantPlanRecord; invoices: PlatformInvoiceRecord[] }>(
        `/platform/tenants/${tenantId}/plan`,
        payload,
        platformOpts(),
      )
    ).data;
  },

  async listInvoices(params?: { status?: PlatformInvoiceStatus | ''; tenant_id?: string; page?: number }): Promise<{
    invoices: PlatformInvoiceRecord[];
    page: number;
    lastPage: number;
    total: number;
  }> {
    const res = await apiClient.get<{ invoices: PlatformInvoiceRecord[] }>('/platform/invoices', {
      ...platformOpts(),
      params: { status: params?.status || undefined, tenant_id: params?.tenant_id || undefined, page: params?.page, per_page: 20 },
    });
    const p = res.meta.pagination;
    return {
      invoices: res.data.invoices,
      page: p?.page ?? 1,
      lastPage: p?.last_page ?? 1,
      total: p?.total ?? res.data.invoices.length,
    };
  },

  async invoiceProofBlob(invoiceId: string): Promise<Blob> {
    return apiClient.blob(`/platform/invoices/${invoiceId}/proof`, platformOpts());
  },

  async markInvoicePaid(invoiceId: string, note?: string): Promise<PlatformInvoiceRecord> {
    return (
      await apiClient.post<{ invoice: PlatformInvoiceRecord }>(
        `/platform/invoices/${invoiceId}/mark-paid`,
        { note: note || undefined },
        platformOpts(),
      )
    ).data.invoice;
  },

  async returnInvoice(invoiceId: string, reason: string): Promise<PlatformInvoiceRecord> {
    return (
      await apiClient.post<{ invoice: PlatformInvoiceRecord }>(
        `/platform/invoices/${invoiceId}/return`,
        { reason },
        platformOpts(),
      )
    ).data.invoice;
  },

  /** Tenant owner endpoints */
  async getMyTenantPlan(): Promise<{ plan: TenantPlanRecord | null; invoices: PlatformInvoiceRecord[] }> {
    return (await apiClient.get<{ plan: TenantPlanRecord | null; invoices: PlatformInvoiceRecord[] }>('/tenant/plan')).data;
  },

  async submitTenantInvoiceProof(invoiceId: string, proof: File, reference?: string): Promise<PlatformInvoiceRecord> {
    const form = new FormData();
    form.append('proof', proof);
    if (reference?.trim()) form.append('reference', reference.trim());
    return (
      await apiClient.post<{ invoice: PlatformInvoiceRecord }>(`/tenant/plan/invoices/${invoiceId}/proof`, form)
    ).data.invoice;
  },
};
