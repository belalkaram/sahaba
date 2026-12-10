/**
 * Outcome of loading one piece of public academy data on the server (PERF-11).
 *
 * "Not found" and "failed" stay distinct from "empty" (Recovery rules §4): an empty list is
 * `{ status: 'ready', data: [] }`, a 404 is `not_found`, anything else that went wrong is `error`.
 * Plain data only, so a result can be passed from a Server Component to a Client Component.
 */
export type PublicResult<T> =
  | { status: 'ready'; data: T }
  | { status: 'not_found' }
  | { status: 'error' };
