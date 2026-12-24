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
  isCreator: boolean;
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
  /** One learner / all learners: «مشترك / المشتركين» for a creator, «طالب / الطلاب» otherwise. */
  learner: string;
  learners: string;
  /** Page and menu names that differ for a creator. */
  usersPage: string;
  /** Rewrites school nouns in a sentence for this tenant: «طلاب/طالب» become «مشتركين/مشترك» for a creator. */
  t: (text: string) => string;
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

export function isContentCreator(tenant: TenantKindSource | null | undefined): boolean {
  return tenant?.type === 'content_creator';
}

/**
 * Rewrites school nouns for a content creator: «الطلاب» → «المشتركين», «للطالب» → «للمشترك»,
 * «المواد» → «المحتوى», «الحصة المباشرة» → «البث المباشر», «المعلم» → «مقدّم المحتوى».
 * The stem changes; prefixes (ال، لل، و) and suffixes (ك، هم) stay. Order matters: longer phrases first.
 */
const CREATOR_RULES: [RegExp, string][] = [
  [/حصص مباشرة|حصة مباشرة/g, 'بث مباشر'],
  [/الحصص المباشرة/g, 'البث المباشر'],
  [/حصصك/g, 'بثوثك'],
  [/حصص/g, 'بثوث'],
  [/حصة/g, 'بث'],
  [/مقرراتك/g, 'محتواك'],
  [/مقرراتي/g, 'محتواي'],
  [/مقررات/g, 'محتوى'],
  [/مقرر/g, 'محتوى'],
  [/موادك|مادتك/g, 'محتواك'],
  [/موادي/g, 'محتواي'],
  [/مواد|مادة/g, 'محتوى'],
  [/المعلم المشرف|معلمك/g, 'مقدّم المحتوى'],
  [/معلم/g, 'مقدّم المحتوى'],
  [/طلاب/g, 'مشتركين'],
  [/طالب/g, 'مشترك'],
];

export function toSubscriberText(text: string): string {
  return CREATOR_RULES.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text);
}

export function tenantWording(tenant: TenantKindSource | null | undefined): TenantWording {
  if (isContentCreator(tenant)) {
    return {
      isTeacher: false,
      isCreator: true,
      fem: false,
      kind: 'صانع محتوى',
      the: 'صانع المحتوى',
      this: 'صانع المحتوى هذا',
      verified: 'صانع محتوى معتمد',
      featured: 'مميّز',
      learner: 'مشترك',
      t: toSubscriberText,
      learners: 'المشتركين',
      usersPage: 'المشتركين',
      g: (_f, m) => m,
    };
  }
  if (isIndependentTeacher(tenant)) {
    return {
      isTeacher: true,
      isCreator: false,
      fem: false,
      kind: 'معلم مستقل',
      the: 'المعلم',
      this: 'هذا المعلم',
      verified: 'معلم معتمد',
      featured: 'مميّز',
      learner: 'طالب',
      t: (s) => s,
      learners: 'الطلاب',
      usersPage: 'المستخدمين',
      g: (_f, m) => m,
    };
  }
  const org = ORG[tenant?.organization_kind ?? ''] ?? ORG.academy;
  return {
    isTeacher: false,
    isCreator: false,
    fem: org.fem,
    kind: org.kind,
    the: org.the,
    this: `${org.fem ? 'هذي' : 'هذا'} ${org.the}`,
    verified: `${org.kind} ${org.fem ? 'معتمدة' : 'معتمد'}`,
    featured: org.fem ? 'مميّزة' : 'مميّز',
    learner: 'طالب',
    t: (s) => s,
    learners: 'الطلاب',
    usersPage: 'المستخدمين',
    g: (f, m) => (org.fem ? f : m),
  };
}
