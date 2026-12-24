/** The academy's public page link and what this person already saw of it. Pure, so the node test runner loads it. */

export function publicPageUrl(origin: string, slug: string): string {
  return `${origin.replace(/\/+$/, '')}/a/${encodeURIComponent(slug)}`;
}

export function whatsappShareUrl(name: string, url: string): string {
  return `https://wa.me/?text=${encodeURIComponent(`${name}\n${url}`)}`;
}

export interface PublicPageNotice {
  /** The first-time window was closed. */
  seen: boolean;
  collapsed: boolean;
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Per academy and person: two people on one device each get their own first time. */
export function noticeKey(tenantId: string, userId: string): string {
  return `sahaba.public-page.${tenantId}.${userId}`;
}

/** Storage that cannot be read counts as seen: a window that opens on every visit is worse than none. */
export function readNotice(store: Store | undefined, key: string): PublicPageNotice {
  if (!store) return { seen: true, collapsed: false };
  try {
    const saved = JSON.parse(store.getItem(key) ?? '{}') as Partial<PublicPageNotice> | null;
    return { seen: saved?.seen === true, collapsed: saved?.collapsed === true };
  } catch {
    return { seen: true, collapsed: false };
  }
}

export function saveNotice(store: Store | undefined, key: string, notice: PublicPageNotice): void {
  try {
    store?.setItem(key, JSON.stringify(notice));
  } catch {
    // Private mode or a full store: the choice lasts for this visit only.
  }
}
