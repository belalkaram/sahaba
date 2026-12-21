/** An audit entry as the API returns it: the stored row plus the plain-Arabic reading of it. */
export interface AuditRow {
  id: string | number;
  action: string;
  action_label: string;
  group: string | null;
  group_label: string | null;
  actor_type?: string | null;
  actor_name: string | null;
  actor_email?: string | null;
  entity_name: string | null;
  details: { label: string; value: string }[];
  created_at: string;
}

export interface AuditPage {
  audit_logs: AuditRow[];
  groups: { key: string; label: string }[];
  pagination: { current_page: number; last_page?: number; per_page: number; total: number };
}

export interface AuditQuery {
  group?: string;
  /** Saudi days, YYYY-MM-DD. */
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

const ACTORS: Record<string, string> = {
  system: 'النظام',
  public: 'زائر',
  support: 'الدعم الفني',
  platform_admin: 'إدارة المنصة',
  platform_user: 'إدارة المنصة',
  platform_token: 'إدارة المنصة',
};

/** Who did it: the person's name when known, otherwise their role in plain words. */
export function actorName(row: Pick<AuditRow, 'actor_name' | 'actor_email' | 'actor_type'>): string {
  return row.actor_name ?? ACTORS[row.actor_type ?? ''] ?? row.actor_email ?? 'مستخدم محذوف';
}
