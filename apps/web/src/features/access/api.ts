import { apiClient } from '../../lib/api-client';
import type { SessionAccess } from '../../lib/access';
import { toPermissions, type ApiCatalog, type PermissionItem } from '../roles/lib/role-permissions';
import type { Exceptions, Grants } from './lib/matrix';

export interface RoleRecord {
  id: string;
  name: string;
  label: string;
  description: string | null;
  is_system: boolean;
  users_count?: number;
  hidden_pages: string[];
  permissions: Grants;
}

export interface UserAccess {
  user: { id: string; name: string; type: string; is_owner: boolean };
  roles: { id: string; name: string; label: string; hidden_pages: string[] }[];
  role_permissions: Grants;
  permissions: Grants;
  ceiling: string[];
  override: { permissions?: Exceptions; hidden_pages?: string[]; expires_at?: string | null } | null;
  override_active: boolean;
  access: SessionAccess;
}

/** PHP sends an empty map as `[]`. */
const map = (value: unknown): Grants => (value && !Array.isArray(value) ? (value as Grants) : {});

export const accessApi = {
  async catalog(): Promise<PermissionItem[]> {
    return toPermissions((await apiClient.get<ApiCatalog>('/permissions')).data);
  },
  async roles(): Promise<RoleRecord[]> {
    const { data } = await apiClient.get<RoleRecord[]>('/roles');
    return data.map((r) => ({ ...r, permissions: map(r.permissions) }));
  },
  async createRole(body: { name: string; label: string; permissions: Grants; hidden_pages: string[] }): Promise<string> {
    return (await apiClient.post<{ id: string }>('/roles', body)).data.id;
  },
  async updateRole(id: string, body: { label: string; permissions: Grants; hidden_pages: string[] }): Promise<void> {
    await apiClient.put(`/roles/${id}`, body);
  },
  async deleteRole(id: string): Promise<void> {
    await apiClient.delete(`/roles/${id}`);
  },
  async user(id: string): Promise<UserAccess> {
    return normalize((await apiClient.get<UserAccess>(`/users/${id}/access`)).data);
  },
  async updateUser(id: string, body: { permissions: Exceptions; hidden_pages: string[]; expires_at: string | null }): Promise<UserAccess> {
    return normalize((await apiClient.put<UserAccess>(`/users/${id}/access`, body)).data);
  },
};

function normalize(data: UserAccess): UserAccess {
  return { ...data, role_permissions: map(data.role_permissions), permissions: map(data.permissions) };
}
