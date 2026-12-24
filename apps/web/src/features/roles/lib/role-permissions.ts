/**
 * The permission catalog and its scopes (DAC-1, P5).
 * Backend: RoleController + config/authorization.php.
 */

export interface PermissionItem {
  name: string;
  label: string;
  module: string;
  allowed_scopes: string[];
}

// GET /permissions → data is { module: { name: { label, scopes } } }.
export type ApiCatalog = Record<string, Record<string, { label?: string; scopes?: string[] }>>;

export function toPermissions(data: ApiCatalog | null | undefined): PermissionItem[] {
  return Object.entries(data ?? {}).flatMap(([module, perms]) =>
    Object.entries(perms).map(([name, p]) => ({ name, label: p.label ?? name, module, allowed_scopes: p.scopes ?? ['tenant'] })),
  );
}

/** Scopes a staff role can hold, narrowest first. `self` and `linked` belong to students and parents. */
const STAFF_SCOPES = ['own', 'assigned', 'branch', 'tenant'];

const SCOPE_LABELS: Record<string, string> = {
  self: 'بياناته هو فقط (للطالب)',
  linked: 'أبناؤه فقط (لولي الأمر)',
  own: 'طلابه ومواده فقط',
  assigned: 'المسندين له',
  branch: 'فرعه',
  tenant: 'المؤسسة كلها',
};

export function scopeLabel(scope: string): string {
  return SCOPE_LABELS[scope] ?? scope;
}

export function staffScopes(permission: PermissionItem): string[] {
  return STAFF_SCOPES.filter((s) => permission.allowed_scopes.includes(s));
}
