import { apiClient } from './api-client';

/**
 * Address of an image the API names by path (`/api/v1/public/...` or `/public/...`). The API lives on
 * its own host, so a bare path in <img src> would ask the website for it and fail. Full links stay as they are.
 */
export function mediaSrc(path: string | null | undefined): string | null {
  if (!path) return null;
  if (/^(https?:|data:|blob:)/i.test(path)) return path;
  return apiClient.url(path.replace(/^\/api\/v1\//, '/'));
}
