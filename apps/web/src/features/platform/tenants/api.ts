import { apiClient } from '../../../lib/api-client';
import { platformAuthHeader } from '../../../lib/platform-api';
import type { Tenant } from '../../../types';

export interface TenantOwner {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  status: string;
}

export interface TenantContact {
  phone: string | null;
  phone_published: boolean;
  whatsapp: string | null;
  whatsapp_published: boolean;
  email: string | null;
  email_published: boolean;
}

export interface TenantOverview {
  contact: TenantContact;
  owners: TenantOwner[];
  counts: Record<'students' | 'staff' | 'parents' | 'courses' | 'payments', number>;
}

export interface OwnerInput {
  name?: string;
  email?: string;
  password?: string;
  status?: 'active';
}

const options = () => ({ headers: platformAuthHeader(), skipUnauthorizedHandler: true });

/** OD-70: owners' sign-in details, emptying and deleting. All but the overview need the password typed recently. */
export const tenantControlApi = {
  async overview(id: string): Promise<TenantOverview> {
    return (await apiClient.get<TenantOverview>(`/tenants/${id}/overview`, options())).data;
  },
  /** OD-74: the phone, WhatsApp and email on the account's public page. */
  async saveContact(id: string, contact: TenantContact): Promise<Tenant> {
    return (await apiClient.put<{ tenant: Tenant }>(`/tenants/${id}`, { contact }, options())).data.tenant;
  },
  async addOwner(id: string, data: OwnerInput): Promise<TenantOwner> {
    return (await apiClient.post<{ owner: TenantOwner }>(`/tenants/${id}/owners`, data, options())).data.owner;
  },
  async updateOwner(id: string, ownerId: string, data: OwnerInput): Promise<TenantOwner> {
    return (await apiClient.put<{ owner: TenantOwner }>(`/tenants/${id}/owners/${ownerId}`, data, options())).data.owner;
  },
  /** Shown on the platform's home page, and first there (OD-40). */
  async setListing(id: string, field: 'is_listed' | 'is_featured', value: boolean): Promise<{ is_listed: boolean; is_featured: boolean }> {
    const { academy } = (await apiClient.post<{ academy: { is_listed: boolean; is_featured: boolean } }>(`/platform/directory/academies/${id}/toggle`, { field, value }, options())).data;
    return { is_listed: academy.is_listed, is_featured: academy.is_featured };
  },
  async wipeData(id: string, confirmSlug: string): Promise<{ files_deleted: boolean }> {
    return (await apiClient.post<{ files_deleted: boolean }>(`/tenants/${id}/wipe-data`, { confirm_slug: confirmSlug }, options())).data;
  },
  async remove(id: string, confirmSlug: string): Promise<{ files_deleted: boolean; drive_folders_left: number }> {
    return (await apiClient.delete<{ files_deleted: boolean; drive_folders_left: number }>(`/tenants/${id}`, { ...options(), body: { confirm_slug: confirmSlug } })).data;
  },
};
