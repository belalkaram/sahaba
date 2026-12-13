import { ApiError } from './api-client';

/**
 * The message to show for a failed API call. apiClient throws ApiError (the server's `error.message`); the
 * `response.data` shape is kept for errors that still come from older axios-style callers.
 */
export function apiMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    return err.message && !/^(Request failed|HTTP_ERROR_)/.test(err.message) ? err.message : fallback;
  }
  const legacy = (err as { response?: { data?: { message?: unknown; error?: { message?: unknown } } } } | null)?.response?.data;
  const message = legacy?.error?.message ?? legacy?.message;
  return typeof message === 'string' && message ? message : fallback;
}

/** The server's error code (`error.code`), or '' when the error did not come from the API. */
export function apiErrorCode(err: unknown): string {
  if (err instanceof ApiError) return err.code;
  const code = (err as { response?: { data?: { error?: { code?: unknown } } } } | null)?.response?.data?.error?.code;
  return typeof code === 'string' ? code : '';
}
