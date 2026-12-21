/**
 * `<academy>.sahabaplatform.com` is the academy's own address. The web proxy sends a visit to its root
 * to the academy landing page on the main domain: `<academy>.sahabaplatform.com` -> `/a/<academy>`.
 */

/** Names that belong to the platform itself and never mean an academy (kept in step with the API's reserved slugs). */
const RESERVED_LABELS = new Set([
  'www', 'api', 'app', 'admin', 'platform', 'system', 'demo', 'auth', 'public', 'login', 'register', 'root', 'mail', 'support',
  'smtp', 'imap', 'ftp', 'cdn', 'static', 'assets', 'status',
]);

const SLUG = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/** The academy slug named by a request host, or null for the main domain, platform names and other hosts. */
export function tenantSlugFromHost(host: string | null | undefined, rootDomain: string): string | null {
  if (!host) return null;
  const root = rootDomain.trim().toLowerCase().replace(/^\.+|\.+$/g, '');
  const name = host.trim().toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
  if (!root || !name.endsWith(`.${root}`)) return null;

  const label = name.slice(0, -(root.length + 1));
  if (label.includes('.') || !SLUG.test(label) || RESERVED_LABELS.has(label)) return null;
  return label;
}
