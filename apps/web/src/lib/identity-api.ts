/**
 * ADR-003 / G-11 — global identity: sign in with a WhatsApp OTP, accept invitations, list and open workspaces.
 * The identity session lives in sessionStorage (this tab only) and opens no tenant data; opening a workspace
 * returns an ordinary tenant token that the usual token store keeps. The feature is closed until the API's
 * IDENTITY_ENABLED is true (`GET /public/config` → identity_enabled).
 */
import { apiClient } from './api-client';
import type { Experience } from '../types/auth';

const SESSION_KEY = 'lms_identity_token';

export type IdentityPersona = 'staff' | 'student' | 'parent';

export interface IdentityLinkView {
  id: string;
  status: 'invited' | 'active' | 'revoked';
  persona: IdentityPersona;
  user_name: string;
  tenant: { id: string; name: string; slug: string } | null;
}

export interface IdentityScheduleItem {
  id: string;
  title: string;
  class_name: string | null;
  starts_at: string;
  ends_at: string | null;
  status: string;
  tenant: { id: string; slug: string; name: string };
}

export interface TenantIdentityLink {
  id: string;
  user_id: string;
  user_name: string;
  persona: IdentityPersona;
  status: 'invited' | 'active' | 'revoked';
  invited_by_name: string | null;
  accepted_at: string | null;
  created_at: string | null;
}

export const identitySession = {
  get: (): string | null => (typeof window === 'undefined' ? null : sessionStorage.getItem(SESSION_KEY)),
  set: (token: string): void => sessionStorage.setItem(SESSION_KEY, token),
  clear: (): void => {
    if (typeof window !== 'undefined') sessionStorage.removeItem(SESSION_KEY);
  },
};

function auth(): { headers: Record<string, string>; skipUnauthorizedHandler: true } {
  const token = identitySession.get();
  return { headers: token ? { Authorization: `Bearer ${token}` } : {}, skipUnauthorizedHandler: true as const };
}

export const identityApi = {
  async requestOtp(phone: string): Promise<void> {
    await apiClient.post('/identity/otp/request', { phone }, { skipUnauthorizedHandler: true });
  },
  async verifyOtp(phone: string, code: string): Promise<void> {
    const res = await apiClient.post<{ token: string }>('/identity/otp/verify', { phone, code }, { skipUnauthorizedHandler: true });
    identitySession.set(res.data.token);
  },
  async logout(): Promise<void> {
    try {
      await apiClient.post('/identity/logout', {}, auth());
    } finally {
      identitySession.clear();
    }
  },
  async invitations(): Promise<IdentityLinkView[]> {
    return (await apiClient.get<{ invitations: IdentityLinkView[] }>('/identity/invitations', auth())).data.invitations;
  },
  async accept(id: string): Promise<void> {
    await apiClient.post(`/identity/invitations/${id}/accept`, {}, auth());
  },
  async decline(id: string): Promise<void> {
    await apiClient.post(`/identity/invitations/${id}/decline`, {}, auth());
  },
  async workspaces(): Promise<IdentityLinkView[]> {
    return (await apiClient.get<{ workspaces: IdentityLinkView[] }>('/identity/workspaces', auth())).data.workspaces;
  },
  async openWorkspace(id: string): Promise<{ token: string; tenant_slug: string; experience: Experience }> {
    const res = await apiClient.post<{ token: string; tenant_slug: string; experience: Experience }>(`/identity/workspaces/${id}/token`, {}, auth());
    return res.data;
  },
  async schedule(): Promise<IdentityScheduleItem[]> {
    return (await apiClient.get<{ sessions: IdentityScheduleItem[] }>('/identity/schedule', auth())).data.sessions;
  },

  // Tenant side (needs the signed-in tenant user's own token, which apiClient already sends).
  async tenantLinks(userId: string): Promise<TenantIdentityLink[]> {
    return (await apiClient.get<{ links: TenantIdentityLink[] }>('/identity/links', { params: { user_id: userId } })).data.links;
  },
  async invite(userId: string): Promise<void> {
    await apiClient.post('/identity/links', { user_id: userId });
  },
  async revoke(linkId: string): Promise<void> {
    await apiClient.delete(`/identity/links/${linkId}`);
  },
};
