/**
 * The API's error message, or the given fallback text. Self-contained (no imports) so the node unit tests can
 * load it directly. apiClient throws ApiError, an Error with `code` and `status`; older callers carried
 * `response.data.message`. Same rules as src/lib/api-message.ts.
 */
export function apiMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && 'status' in err && 'code' in err) {
    return err.message && !/^(Request failed|HTTP_ERROR_)/.test(err.message) ? err.message : fallback;
  }
  const message = (err as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message;
  return typeof message === 'string' && message ? message : fallback;
}
