/**
 * ADR-007 §8: server-to-server cache invalidation for published academy pages.
 *
 * The API calls this after a landing publish (TenantLandingService::revalidatePublicPages) with the
 * shared secret in `X-Revalidate-Secret`. Only the tag `tenant-landing-{slug}` is accepted.
 * `expire: 0` makes the next request wait for fresh data instead of serving the old page once.
 * Never call this from the browser; REVALIDATE_SECRET must not be a NEXT_PUBLIC_* variable.
 */
import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { NextResponse } from 'next/server';

const TAG_PATTERN = /^tenant-landing-[A-Za-z0-9_-]{1,100}$/;

function secretMatches(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const expected = process.env.REVALIDATE_SECRET;
  if (!expected) {
    return NextResponse.json({ error: 'NOT_CONFIGURED' }, { status: 503 });
  }

  const provided = request.headers.get('x-revalidate-secret') ?? '';
  if (!secretMatches(provided, expected)) {
    return NextResponse.json({ error: 'FORBIDDEN' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_BODY' }, { status: 400 });
  }

  const tag = (body as { tag?: unknown } | null)?.tag;
  if (typeof tag !== 'string' || !TAG_PATTERN.test(tag)) {
    return NextResponse.json({ error: 'INVALID_TAG' }, { status: 422 });
  }

  revalidateTag(tag, { expire: 0 });
  return NextResponse.json({ revalidated: tag });
}
