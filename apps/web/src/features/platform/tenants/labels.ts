import type { Tenant } from '../../../types';

export const ORGANIZATION_KINDS = [
  { value: 'center', label: 'مركز تعليمي' },
  { value: 'academy', label: 'أكاديمية' },
  { value: 'school', label: 'مدرسة' },
  { value: 'institute', label: 'معهد' },
];

/** What kind of account this is, in words. Accounts made before OD-23 hold the kind in `type`. */
export function tenantTypeLabel(tenant: Pick<Tenant, 'type' | 'organization_kind'>): string {
  if (tenant.type === 'individual_teacher') return 'معلم مستقل';
  if (tenant.type === 'content_creator') return 'صانع محتوى';
  const kind = tenant.type === 'organization' ? tenant.organization_kind : tenant.type;
  return ORGANIZATION_KINDS.find((k) => k.value === kind)?.label ?? 'مؤسسة';
}

export function loginUrl(slug: string): string {
  return `${window.location.origin}/login?tenant=${encodeURIComponent(slug)}`;
}
