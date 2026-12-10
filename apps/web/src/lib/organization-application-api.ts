/**
 * F6 / OD-26: organization sign-ups waiting for the platform super admin.
 * GET /platform/organization-applications, POST …/{id}/approve | reject.
 */
import { apiClient } from './api-client';
import { getPlatformToken } from './platform-api';

export type OrganizationApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface OrganizationApplication {
  id: string;
  name: string;
  slug: string;
  organization_kind: string;
  services: string[];
  city: string | null;
  admin_name: string;
  admin_email: string;
  admin_phone: string | null;
  status: OrganizationApplicationStatus;
  tenant: { id: string; name: string; slug: string; status: string } | null;
  reviewed_by_name: string | null;
  reviewed_at: string | null;
  decision_note: string | null;
  created_at: string;
}

/** GET /public/organization-applications/status — what the applicant sees (no PII beyond the name). */
export interface PublicApplicationStatus {
  name: string;
  status: OrganizationApplicationStatus;
  decision_note: string | null;
  tenant_slug: string | null;
}

function platformOptions(): { headers: Record<string, string>; skipUnauthorizedHandler: true } {
  const token = getPlatformToken();
  return { headers: token ? { Authorization: `Bearer ${token}` } : {}, skipUnauthorizedHandler: true };
}

export const organizationApplicationApi = {
  async publicStatus(slug: string, code: string): Promise<PublicApplicationStatus> {
    return (await apiClient.get<PublicApplicationStatus>('/public/organization-applications/status', { params: { slug, code } })).data;
  },
  async list(params: { status?: OrganizationApplicationStatus; kind?: string; page?: number }): Promise<{
    items: OrganizationApplication[];
    pendingCount: number;
    total: number;
    lastPage: number;
  }> {
    const res = await apiClient.get<{ applications: OrganizationApplication[]; pending_count: number }>(
      '/platform/organization-applications',
      { ...platformOptions(), params: { ...params, per_page: 20 } },
    );
    const p = res.meta.pagination;
    return { items: res.data.applications, pendingCount: res.data.pending_count, total: p?.total ?? 0, lastPage: p?.last_page ?? 1 };
  },
  async approve(id: string, note?: string): Promise<OrganizationApplication> {
    return (await apiClient.post<{ application: OrganizationApplication }>(`/platform/organization-applications/${id}/approve`, { note }, platformOptions())).data.application;
  },
  async reject(id: string, reason: string): Promise<OrganizationApplication> {
    return (await apiClient.post<{ application: OrganizationApplication }>(`/platform/organization-applications/${id}/reject`, { reason }, platformOptions())).data.application;
  },
};
