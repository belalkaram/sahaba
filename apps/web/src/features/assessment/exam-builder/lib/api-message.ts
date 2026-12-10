/** The API's error message (`response.data.message`), or the given fallback text. */
export function apiMessage(err: unknown, fallback: string): string {
  const message = (err as { response?: { data?: { message?: unknown } } } | null)?.response?.data?.message;
  return typeof message === 'string' && message ? message : fallback;
}
