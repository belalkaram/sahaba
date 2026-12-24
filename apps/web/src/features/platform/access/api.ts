import { apiClient } from '../../../lib/api-client';
import { platformAuthHeader, type PlatformModule } from '../../../lib/platform-api';
import type { AccessPortal } from '../../../config/access-registry.generated';

export type Section = 'pages' | 'modules' | 'permissions';
export interface Rule {
  state: 'open' | 'closed';
  message?: string;
  from?: string;
  until?: string;
}
export interface Rules {
  pages?: Record<string, Rule>;
  modules?: Record<string, Rule>;
  permissions?: Record<string, Rule>;
  labels?: Record<string, string>;
  order?: Record<string, number>;
}
export interface RegistryPage {
  key: string;
  label: string;
  path: string;
  portals: AccessPortal[];
  module: string | null;
  parent: string | null;
  locked: boolean;
  redirect: boolean;
  requires: string[];
  requires_any: string[][];
  dependents: string[];
}
export interface Registry {
  pages: RegistryPage[];
  modules: PlatformModule[];
  permissions: { name: string; label: string; module: string; scopes: string[] }[];
  types: { key: string; label: string }[];
  exceptions: { scope: string; scope_key: string; version: number; updated_at: string }[];
}
export interface PageState {
  key: string;
  open: boolean;
  reason: string | null;
  by: string | null;
  message: string | null;
  until: string | null;
}
export interface ScopeState {
  scope: ScopeKind;
  scope_key: string;
  name: string;
  tenant_type: string | null;
  version: number;
  rules: Rules;
  pages: PageState[];
  modules: { key: string; enabled: boolean | null; open: boolean; closed_by: string | null; allowed: boolean }[];
  closed_permissions: string[];
  labels: Record<string, string>;
  order: Record<string, number>;
  gate_mode: 'enforce' | 'report' | 'off';
}
export type ScopeKind = 'platform' | 'type' | 'tenant';
export interface Scope {
  scope: ScopeKind;
  scope_key: string;
}
export interface Change {
  section: Section;
  key: string;
  state: 'open' | 'closed' | 'inherit';
  message?: string | null;
  from?: string | null;
  until?: string | null;
}
export interface ChangeSet {
  changes?: Change[];
  labels?: Record<string, string | null>;
  order?: Record<string, number | null>;
  copy_from?: string;
}
export interface AffectedPage {
  key: string;
  label: string;
  portals: AccessPortal[];
  reason?: string;
  by_label?: string | null;
  loses?: string[];
}
export interface Impact {
  version: number;
  blocked: { code: string; message: string; key: string | null }[];
  closes: AffectedPage[];
  opens: AffectedPage[];
  weakened: AffectedPage[];
  still_closed: AffectedPage[];
  modules_off: string[];
  permissions_closed: string[];
  permissions_opened: string[];
  audience: Record<'tenants' | 'students' | 'staff' | 'parents' | 'open_attempts' | 'open_instalments', number | null>;
  warnings: string[];
}
export interface HistoryItem {
  id: number;
  version: number;
  reason: string;
  actor: string;
  reverts_id: number | null;
  created_at: string;
  differences: { section: string; key: string; label: string; before: unknown; after: unknown }[];
}
export interface RoleTemplate {
  name: string;
  label: string;
  editable: boolean;
  permissions: Record<string, string>;
  default_permissions: Record<string, string>;
  hidden_pages: string[];
  customized: boolean;
  version: number;
  tenants: number;
}

const options = () => ({ headers: platformAuthHeader(), skipUnauthorizedHandler: true });
const BASE = '/platform/access';
const query = (scope: Scope) => ({ scope: scope.scope, scope_key: scope.scope_key });

export const accessPolicyApi = {
  registry: async () => (await apiClient.get<Registry>(`${BASE}/registry`, options())).data,
  state: async (scope: Scope) => (await apiClient.get<ScopeState>(BASE, { ...options(), params: query(scope) })).data,
  preview: async (scope: Scope, set: ChangeSet) => (await apiClient.post<Impact>(`${BASE}/preview`, { ...scope, ...set }, options())).data,
  apply: async (scope: Scope, set: ChangeSet, version: number, reason: string) =>
    (await apiClient.post<Impact & { change_id: number }>(`${BASE}/apply`, { ...scope, ...set, version, reason }, options())).data,
  history: async (scope: Scope, page: number) =>
    (await apiClient.get<{ changes: HistoryItem[]; pagination: { current_page: number; last_page: number; total: number } }>(`${BASE}/changes`, { ...options(), params: { ...query(scope), page } })).data,
  previewRevert: async (id: number) => (await apiClient.post<Impact>(`${BASE}/changes/${id}/preview`, {}, options())).data,
  revert: async (id: number, version: number, reason: string) => (await apiClient.post<Impact>(`${BASE}/changes/${id}/revert`, { version, reason }, options())).data,
  roles: async (type: string) => (await apiClient.get<{ roles: RoleTemplate[] }>(`${BASE}/roles`, { ...options(), params: { tenant_type: type } })).data.roles,
  saveRole: async (role: string, body: { tenant_type: string; version: number; reason: string; reset?: boolean; permissions?: Record<string, string>; hidden_pages?: string[] }) =>
    (await apiClient.put<{ role: RoleTemplate; tenants: number }>(`${BASE}/roles/${role}`, body, options())).data,
  /** The password again; counts for this session for a few minutes. */
  confirm: async (password: string) => (await apiClient.post<{ confirmed_until: string }>('/platform/auth/confirm', { password }, options())).data,
};
