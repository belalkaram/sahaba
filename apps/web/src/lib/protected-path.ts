/** Route groups that need a signed-in person; src/proxy.ts sends signed-out visitors of these to sign-in. */
const PROTECTED_PREFIXES = [
  '/teacher',
  '/staff',
  '/student',
  '/parent',
  '/admin',
  '/notifications',
  // Secure exam runner: signed-out visitors are sent to /login at the edge, not only by the client guard.
  '/exam',
];

/** Whole segments only: `/teacher` and `/teacher/...` are protected, the public `/teachers` and `/parent-login` are not. */
export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}
