import { apiClient, type ApiMeta } from './api-client';
import type { AuditPage, AuditQuery } from '../features/audit/audit-types';
import { withLinks, type LinkedChild, type LinkedParent } from './user-links';

export interface ParentProfileItem {
  id: string;
  status: string;
  whatsapp_opt_in?: boolean;
  user: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
  };
  students?: {
    id: string;
    student_code: string;
    user?: {
      name: string;
      phone: string | null;
    };
    pivot?: {
      relation_type?: string;
    };
  }[];
}

export interface UserSummary {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  persona: 'student' | 'staff' | 'parent';
  status: 'active' | 'suspended';
  branch_id: string | null;
  created_at: string;
  roles?: { id: string; name: string; display_name: string }[];
  student?: {
    id: string;
    student_code: string;
    grade_level: string | null;
    branch_id: string | null;
  } | null;
  staff?: {
    id: string;
    staff_type: string;
  } | null;
  parent?: {
    id: string;
    national_id: string | null;
    whatsapp_opt_in?: boolean;
  } | null;
  parent_profile?: {
    id: string;
    national_id: string | null;
    whatsapp_opt_in?: boolean;
    students?: {
      id: string;
      student_code: string;
      user?: { name: string; phone: string | null };
      pivot?: { relation_type?: string };
    }[];
  } | null;
  children?: LinkedChild[];
  parents?: LinkedParent[];
}

export interface UserDetail extends UserSummary {
  effective_permissions?: string[];
  branch?: { id: string; name: string; code: string } | null;
  children?: LinkedChild[];
  parents?: LinkedParent[];
}

export interface Branch {
  id: string;
  name: string;
  code: string | null;
  status: 'active' | 'inactive';
  ownership: BranchOwnership;
  host_name: string | null;
  address: string | null;
  city: string | null;
  map_url: string | null;
  contact_phone: string | null;
  manager_name: string | null;
  email: string | null;
  working_hours: string | null;
  notes: string | null;
  classrooms_count: number;
  classes_count: number;
  /** Seats of the active rooms; null when the branch has none. */
  total_capacity: number | string | null;
  classrooms: Classroom[];
}

export type BranchOwnership = 'owned' | 'rented' | 'external_center';

/** What the branch form sends (names as the API stores them). */
export type BranchInput = Pick<
  Branch,
  'name' | 'code' | 'status' | 'ownership' | 'host_name' | 'address' | 'city' | 'map_url' | 'contact_phone' | 'manager_name' | 'email' | 'working_hours' | 'notes'
>;

export interface Classroom {
  id: string;
  branch_id: string;
  name: string;
  code: string | null;
  capacity: number;
  room_type: string;
  status: 'active' | 'inactive';
  floor: string | null;
  equipment: string[] | null;
  notes: string | null;
  upcoming_sessions_count?: number;
}

export type ClassroomInput = Pick<Classroom, 'name' | 'code' | 'capacity' | 'room_type' | 'status' | 'floor' | 'equipment' | 'notes'>;

export interface StudentImportRecord {
  id: string;
  file_name: string;
  total_rows: number;
  imported_count: number;
  failed_count: number;
  status: 'queued' | 'completed' | 'failed' | 'processing';
  summary_log: {
    imported?: { row: number; name: string; code: string }[];
    failed?: { row: number; error: string; raw: Record<string, string> }[];
  } | null;
  created_at: string;
}

export interface TenantCurrentInfo {
  id: string;
  name: string;
  slug: string;
  type: string;
  auth_mode: string;
  status: string;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  brand_tagline: string | null;
  accepts_registrations?: boolean;
  brand_settings: Record<string, unknown>;
  domains: string[];
  features: string[];
}

export interface NotificationSettings {
  notification_email: string | null;
  recipients: string[];
}

export interface RoleItem {
  id: string;
  name: string;
  display_name: string;
  description: string | null;
  permissions_count?: number;
  is_system?: boolean;
}

/** A role as GET /roles and GET /users/{id}/roles return it. */
interface ApiRole {
  id: string;
  name: string;
  label?: string | null;
  description?: string | null;
  is_system?: boolean;
  permissions?: Record<string, string>;
}

function toRoleItem(role: ApiRole): RoleItem {
  return {
    id: role.id,
    name: role.name,
    display_name: role.label || role.name,
    description: role.description ?? null,
    permissions_count: role.permissions ? Object.keys(role.permissions).length : undefined,
    is_system: role.is_system,
  };
}

export interface PermissionCatalogCategory {
  category: string;
  permissions: {
    key: string;
    label: string;
    description: string;
    scopes: string[];
  }[];
}

export interface StaffListItem {
  id: string;
  staff_type: string;
  user?: {
    id: string;
    name: string;
    email?: string | null;
    phone?: string | null;
    status?: string;
  } | null;
}

export const adminApi = {
  // ── Users (R2-1) ────────────────────────────────────────────────────────
  async getUsers(params?: {
    persona?: string;
    role?: string;
    status?: string;
    branch_id?: string;
    search?: string;
    page?: number;
    per_page?: number;
  }): Promise<{ users: UserSummary[]; meta: ApiMeta }> {
    const res = await apiClient.get<UserSummary[]>('/users', {
      params: params as Record<string, string | number | boolean>,
    });
    return { users: res.data.map(withLinks), meta: res.meta };
  },

  async getUser(id: string): Promise<UserDetail> {
    const res = await apiClient.get<{ user: UserDetail }>(`/users/${id}`);
    return withLinks(res.data.user);
  },

  async resetPassword(userId: string): Promise<{ temporary_password: string; message: string }> {
    const res = await apiClient.post<{ temporary_password: string; message: string }>(
      `/users/${userId}/reset-password`,
      {}
    );
    return res.data;
  },

  async getUserRoles(userId: string): Promise<{ roles: RoleItem[]; user_id: string }> {
    // The API returns the role list itself as `data` (no wrapper object).
    const res = await apiClient.get<ApiRole[]>(`/users/${userId}/roles`);
    return { roles: (res.data ?? []).map(toRoleItem), user_id: userId };
  },

  /** Replaces the user's roles. The API takes role ids (`role_ids`), not names. */
  async updateUserRoles(userId: string, roleIds: string[]): Promise<void> {
    await apiClient.put(`/users/${userId}/roles`, { role_ids: roleIds });
  },

  async getUserEffectivePermissions(userId: string): Promise<{ effective_permissions: string[] }> {
    // The API returns a map of permission name to its widest scope (`{ "courses.view": "tenant" }`), not a list.
    const res = await apiClient.get<Record<string, string> | null>(`/users/${userId}/effective-permissions`);
    const map = res.data && typeof res.data === 'object' && !Array.isArray(res.data) ? res.data : {};
    return {
      effective_permissions: Object.entries(map)
        .map(([name, scope]) => (scope && scope !== 'tenant' ? `${name} (${scope})` : name))
        .sort(),
    };
  },

  // ── Students (R2-1) ─────────────────────────────────────────────────────
  async createStudent(payload: {
    name: string;
    email?: string | null;
    phone?: string | null;
    password?: string | null;
    student_code?: string | null;
    grade_level?: string | null;
    branch_id?: string | null;
    parent_id?: string | null;
    parent_name?: string | null;
    parent_phone?: string | null;
    relation_type?: string | null;
    /** ISO-3166 alpha-2; adult subscribers of a content creator (ADR-012 §3). */
    country?: string | null;
  }): Promise<{ user: UserSummary; student: unknown }> {
    const res = await apiClient.post<{ user: UserSummary; student: unknown }>('/students', payload);
    return res.data;
  },

  async updateStudent(
    id: string,
    payload: {
      name?: string;
      email?: string | null;
      phone?: string | null;
      grade_level?: string | null;
      branch_id?: string | null;
    }
  ): Promise<{ student: unknown }> {
    const res = await apiClient.put<{ student: unknown }>(`/students/${id}`, payload);
    return res.data;
  },

  async suspendStudent(id: string): Promise<void> {
    await apiClient.post(`/students/${id}/suspend`, {});
  },

  async activateStudent(id: string): Promise<void> {
    await apiClient.post(`/students/${id}/activate`, {});
  },

  // ── Staff (R2-1) ────────────────────────────────────────────────────────
  async getStaff(params?: { staff_type?: string; branch_id?: string; page?: number }): Promise<{
    staff: StaffListItem[];
    meta: ApiMeta;
  }> {
    const res = await apiClient.get<{ staff: StaffListItem[] } | StaffListItem[]>('/staff', {
      params: params as Record<string, string | number | boolean>,
    });
    const staff = Array.isArray(res.data) ? res.data : (res.data?.staff ?? []);
    return { staff, meta: res.meta };
  },

  async createStaff(payload: {
    name: string;
    email: string;
    phone?: string | null;
    password?: string | null;
    staff_type?: string;
    roles?: string[];
    branch_ids?: string[];
    bio?: string | null;
  }): Promise<{ user: UserSummary; staff: unknown }> {
    const res = await apiClient.post<{ user: UserSummary; staff: unknown }>('/staff', payload);
    return res.data;
  },

  async getStaffMember(id: string): Promise<{ staff: unknown }> {
    const res = await apiClient.get<{ staff: unknown }>(`/staff/${id}`);
    return res.data;
  },

  async assignStaff(
    id: string,
    payload: {
      classes?: string[];
      courses?: string[];
      branches?: string[];
    }
  ): Promise<void> {
    await apiClient.post(`/staff/${id}/assignments`, payload);
  },
  // ── Parents (R2-1) ──────────────────────────────────────────────────────
  /** `fields: 'options'` brings names and phones only, for a picker. */
  async getParents(params?: { fields?: 'options' }): Promise<{ parents: ParentProfileItem[]; meta: ApiMeta }> {
    const res = await apiClient.get<{ parents?: ParentProfileItem[] } | ParentProfileItem[]>('/parents', {
      params: params as Record<string, string | number | boolean>,
    });
    const list = Array.isArray(res.data) ? res.data : (res.data?.parents ?? []);
    return { parents: list, meta: res.meta };
  },

  async getStudentsWithoutParent(): Promise<{ students: unknown[] }> {
    const res = await apiClient.get<{ students: unknown[] }>('/students?without_parent=1');
    return res.data;
  },

  async setParentWhatsAppOptIn(parentId: string, optIn: boolean): Promise<void> {
    await apiClient.post(`/parents/${parentId}/whatsapp-opt-in`, { opt_in: optIn });
  },

  async createParent(payload: {
    name: string;
    email?: string | null;
    phone: string;
    password?: string | null;
    national_id?: string | null;
    address?: string | null;
    ownership?: 'owned' | 'rented' | 'external_center';
    host_name?: string | null;
    city?: string | null;
    map_url?: string | null;
    contact_phone?: string | null;
    children?: { student_id: string; relation_type?: string }[];
  }): Promise<{ user: UserSummary; parent: unknown }> {
    const res = await apiClient.post<{ user: UserSummary; parent: unknown }>('/parents', payload);
    return res.data;
  },

  async linkParentChild(
    parentId: string,
    payload: { student_id: string; relation_type?: string }
  ): Promise<void> {
    await apiClient.post(`/parents/${parentId}/children`, payload);
  },

  async unlinkParentChild(parentId: string, studentId: string): Promise<void> {
    await apiClient.delete(`/parents/${parentId}/children/${studentId}`);
  },

  // ── CSV Import (R2-2) ───────────────────────────────────────────────────
  async importStudents(file: File): Promise<StudentImportRecord> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.post<{ import: StudentImportRecord }>('/students/import', formData);
    return res.data.import;
  },

  async getImports(): Promise<StudentImportRecord[]> {
    const res = await apiClient.get<{ imports: StudentImportRecord[] }>('/imports');
    return res.data.imports ?? [];
  },

  async getImport(id: string): Promise<StudentImportRecord> {
    const res = await apiClient.get<{ import: StudentImportRecord }>(`/imports/${id}`);
    return res.data.import;
  },

  // ── Branches & Classrooms (R2-3) ────────────────────────────────────────
  async getBranches(): Promise<Branch[]> {
    const res = await apiClient.get<{ branches: Branch[] }>('/branches');
    return res.data.branches ?? [];
  },

  async createBranch(payload: BranchInput): Promise<Branch> {
    const res = await apiClient.post<{ branch: Branch }>('/branches', payload);
    return res.data.branch;
  },

  async getBranch(id: string): Promise<Branch> {
    const res = await apiClient.get<{ branch: Branch }>(`/branches/${id}`);
    return res.data.branch;
  },

  async updateBranch(id: string, payload: BranchInput): Promise<Branch> {
    const res = await apiClient.put<{ branch: Branch }>(`/branches/${id}`, payload);
    return res.data.branch;
  },

  async deleteBranch(id: string): Promise<void> {
    await apiClient.delete(`/branches/${id}`);
  },

  async getBranchClassrooms(branchId: string): Promise<Classroom[]> {
    const res = await apiClient.get<{ classrooms: Classroom[] }>(`/branches/${branchId}/classrooms`);
    return res.data.classrooms ?? [];
  },

  async createClassroom(branchId: string, payload: ClassroomInput): Promise<Classroom> {
    const res = await apiClient.post<{ classroom: Classroom }>(`/branches/${branchId}/classrooms`, payload);
    return res.data.classroom;
  },

  async updateClassroom(id: string, payload: ClassroomInput): Promise<Classroom> {
    const res = await apiClient.put<{ classroom: Classroom }>(`/classrooms/${id}`, payload);
    return res.data.classroom;
  },

  async deleteClassroom(id: string): Promise<void> {
    await apiClient.delete(`/classrooms/${id}`);
  },

  // ── Tenant Settings (R2-7) ──────────────────────────────────────────────
  async getTenantCurrent(): Promise<TenantCurrentInfo> {
    const res = await apiClient.get<TenantCurrentInfo>('/tenant/current');
    return res.data;
  },

  async updateTenantSettings(payload: {
    name?: string;
    logo_url?: string | null;
    primary_color?: string;
    secondary_color?: string;
    brand_tagline?: string | null;
    brand_settings?: Record<string, unknown>;
    auth_mode?: string;
    accepts_registrations?: boolean;
  }): Promise<{ tenant: TenantCurrentInfo; message: string }> {
    const res = await apiClient.put<{ tenant: TenantCurrentInfo; message: string }>(
      '/tenant/settings',
      payload
    );
    return res.data;
  },

  async uploadTenantLogo(file: File): Promise<{ tenant: TenantCurrentInfo; logo_url: string; message: string }> {
    const form = new FormData();
    form.append('image', file);
    const res = await apiClient.post<{ tenant: TenantCurrentInfo; logo_url: string; message: string }>('/tenant/logo', form);
    return res.data;
  },

  async deleteTenantLogo(): Promise<{ tenant: TenantCurrentInfo; message: string }> {
    const res = await apiClient.delete<{ tenant: TenantCurrentInfo; message: string }>('/tenant/logo');
    return res.data;
  },

  tenantLogoBlob(): Promise<Blob> {
    return apiClient.blob('/public/academy/logo');
  },

  /** The main email that hears about new sign-ups, and who is mailed while it is empty. */
  async getNotificationSettings(): Promise<NotificationSettings> {
    return (await apiClient.get<NotificationSettings>('/tenant/notification-settings')).data;
  },

  async updateNotificationSettings(notification_email: string | null): Promise<NotificationSettings> {
    return (await apiClient.put<NotificationSettings>('/tenant/notification-settings', { notification_email })).data;
  },

  // ── Roles & Permissions Catalog (R1A/R2) ────────────────────────────────
  async getRoles(): Promise<RoleItem[]> {
    // The API returns the role list itself as `data` (no wrapper object).
    const res = await apiClient.get<ApiRole[]>('/roles');
    return (res.data ?? []).map(toRoleItem);
  },

  async getPermissions(): Promise<PermissionCatalogCategory[]> {
    const res = await apiClient.get<{ catalog: PermissionCatalogCategory[] }>('/permissions');
    return res.data.catalog ?? [];
  },

  // ── Tenant Audit Logs (R0-4 / R7E) ──────────────────────────────────────
  async getAuditLogs(params: AuditQuery): Promise<AuditPage> {
    const res = await apiClient.get<AuditPage>('/audit-logs', { params: { ...params } });
    return res.data;
  },
};


export interface RegistrationRequestItem {
  id: string;
  reference_code: string;
  full_name: string;
  national_id_masked: string;
  region: string;
  governorate: string;
  address: string;
  grade_label: string;
  student_phone: string;
  guardian_name: string;
  guardian_phone: string;
  guardian_occupation: string | null;
  email: string | null;
  status: 'pending' | 'approved' | 'rejected';
  decision_note: string | null;
  decided_at: string | null;
  created_at: string | null;
  /** Other requests carrying the same national ID (possible duplicate application). */
  duplicate_count: number;
}

/** Student self-registration inbox (tenant admin / independent teacher). */
export const registrationRequestsApi = {
  async list(status: 'pending' | 'approved' | 'rejected' | 'all', page = 1): Promise<{ items: RegistrationRequestItem[]; lastPage: number }> {
    const res = await apiClient.get<RegistrationRequestItem[]>('/registration-requests', { params: { status, page } });
    return { items: res.data, lastPage: res.meta.pagination?.last_page ?? 1 };
  },
  async pendingCount(): Promise<number> {
    const res = await apiClient.get<{ pending: number }>('/registration-requests/pending-count');
    return res.data.pending;
  },
  async approve(id: string, note?: string): Promise<void> {
    await apiClient.post(`/registration-requests/${id}/approve`, { note });
  },
  async reject(id: string, note?: string): Promise<void> {
    await apiClient.post(`/registration-requests/${id}/reject`, { note });
  },
};
