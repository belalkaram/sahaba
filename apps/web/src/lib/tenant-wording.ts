/**
 * How the product names a tenant in copy (COPY-SA-2).
 *
 * A tenant is either an organization (academy, center, school, institute) or an independent
 * teacher. Copy must never call an academy «معلم معتمد» or an independent teacher «أكاديمية»,
 * and Arabic agreement follows the noun (أكاديمية/مدرسة feminine, مركز/معهد/معلم masculine).
 */

export interface TenantKindSource {
  type?: string | null;
  organization_kind?: string | null;
}

export interface TenantWording {
  isTeacher: boolean;
  /** Feminine noun (أكاديمية، مدرسة). */
  fem: boolean;
  /** «أكاديمية» / «مركز» / «مدرسة» / «معهد» / «معلم مستقل» */
  kind: string;
  /** «الأكاديمية» / «المركز» / … / «المعلم» */
  the: string;
  /** «هذي الأكاديمية» / «هذا المركز» / «هذا المعلم» */
  this: string;
  /** «أكاديمية معتمدة» / «مركز معتمد» / «معلم معتمد» */
  verified: string;
  /** «مميّزة» / «مميّز» */
  featured: string;
  /** Picks the feminine or masculine form: `w.g('تراجع', 'يراجع')`. */
  g: (feminine: string, masculine: string) => string;
}

const ORG: Record<string, { kind: string; the: string; fem: boolean }> = {
  academy: { kind: 'أكاديمية', the: 'الأكاديمية', fem: true },
  center: { kind: 'مركز', the: 'المركز', fem: false },
  school: { kind: 'مدرسة', the: 'المدرسة', fem: true },
  institute: { kind: 'معهد', the: 'المعهد', fem: false },
};

export function isIndependentTeacher(tenant: TenantKindSource | null | undefined): boolean {
  return tenant?.type === 'individual_teacher';
}

export function tenantWording(tenant: TenantKindSource | null | undefined): TenantWording {
  if (isIndependentTeacher(tenant)) {
    return {
      isTeacher: true,
      fem: false,
      kind: 'معلم مستقل',
      the: 'المعلم',
      this: 'هذا المعلم',
      verified: 'معلم معتمد',
      featured: 'مميّز',
      g: (_f, m) => m,
    };
  }
  const org = ORG[tenant?.organization_kind ?? ''] ?? ORG.academy;
  return {
    isTeacher: false,
    fem: org.fem,
    kind: org.kind,
    the: org.the,
    this: `${org.fem ? 'هذي' : 'هذا'} ${org.the}`,
    verified: `${org.kind} ${org.fem ? 'معتمدة' : 'معتمد'}`,
    featured: org.fem ? 'مميّزة' : 'مميّز',
    g: (f, m) => (org.fem ? f : m),
  };
}
