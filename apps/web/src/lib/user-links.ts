/**
 * `/users` returns the stored relations (`student.parents[].user`, `parent_profile.students[].user`, `type`,
 * `roles[].label`). The screens read flat `parents`, `children`, `parent` and `persona`: without this step a linked
 * student showed as «بدون ولي أمر».
 */

interface RawPerson {
  id: string;
  user_id?: string;
  user?: { id?: string; name?: string; phone?: string | null } | null;
  pivot?: { relation_type?: string } | null;
}

export interface RawUser {
  type?: string;
  persona?: string;
  roles?: { id: string; name: string; label?: string | null; display_name?: string }[];
  student?: { parents?: RawPerson[] } | null;
  parent?: unknown;
  parent_profile?: { id: string; students?: (RawPerson & { student_code?: string })[] } | null;
}

export interface LinkedParent {
  id: string;
  user_id?: string;
  name: string;
  phone: string | null;
  relation_type?: string;
}

export interface LinkedChild {
  id: string;
  user_id?: string;
  name: string;
  student_code: string;
  relation_type?: string;
}

const RELATIONS: Record<string, string> = { father: 'الأب', mother: 'الأم', guardian: 'ولي الأمر' };

export function relationLabel(relation: string | null | undefined): string {
  return RELATIONS[relation ?? ''] ?? 'ولي الأمر';
}

export function withLinks<T extends object>(user: T): T {
  const raw = user as T & RawUser;
  return {
    ...raw,
    persona: raw.persona ?? raw.type,
    roles: raw.roles?.map((role) => ({ ...role, display_name: role.display_name ?? role.label ?? role.name })),
    parent: raw.parent ?? raw.parent_profile ?? null,
    parents: (raw.student?.parents ?? []).map(
      (p): LinkedParent => ({ id: p.id, user_id: p.user?.id ?? p.user_id, name: p.user?.name ?? 'ولي أمر', phone: p.user?.phone ?? null, relation_type: p.pivot?.relation_type }),
    ),
    children: (raw.parent_profile?.students ?? []).map(
      (s): LinkedChild => ({ id: s.id, user_id: s.user?.id ?? s.user_id, name: s.user?.name ?? s.student_code ?? 'طالب', student_code: s.student_code ?? '', relation_type: s.pivot?.relation_type }),
    ),
  } as T;
}
