/**
 * PERF-11: server-side GET against the public academy API.
 *
 * Server Components only (it reads the server API origin). Every response is cached in the Next
 * data cache for `PUBLIC_REVALIDATE_SECONDS` and tagged `academyCacheTag(slug)` — the same lifetime
 * and tag the layout's profile fetch has always used, so one `revalidateTag` refreshes the whole
 * academy site. Only 200 responses are cached; a 404 or a failure is retried on the next request.
 *
 * Requests carry no credentials: these endpoints return published, opt-in content only. The
 * editor's draft preview never goes through here (it needs the browser token; see LandingShell).
 */
import { serverApiBase } from '../../../lib/server-api-base';
import type { PublicResult } from '../types';

export const PUBLIC_REVALIDATE_SECONDS = 60;

/** Cache tag shared by every public fetch of one academy. */
export function academyCacheTag(slug: string): string {
  return `tenant-landing-${slug}`;
}

/**
 * GET `/public/academy{path}` for `slug` and unwrap the `{ data }` envelope with `pick`.
 * A malformed body counts as an error, never as empty data.
 */
export async function fetchPublicAcademy<T>(
  slug: string,
  path: string,
  pick: (data: unknown) => T | undefined,
): Promise<PublicResult<T>> {
  const base = serverApiBase();
  if (!base) return { status: 'error' };
  try {
    const res = await fetch(`${base}/public/academy${path}`, {
      headers: { Accept: 'application/json', 'X-Tenant-Slug': slug },
      next: { tags: [academyCacheTag(slug)], revalidate: PUBLIC_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 404) return { status: 'not_found' };
    if (!res.ok) return { status: 'error' };
    const json = (await res.json()) as { data?: unknown };
    const data = json?.data === undefined ? undefined : pick(json.data);
    return data === undefined || data === null ? { status: 'error' } : { status: 'ready', data };
  } catch {
    return { status: 'error' };
  }
}
