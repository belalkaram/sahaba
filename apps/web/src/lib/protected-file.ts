import { apiClient } from './api-client';

/**
 * Files behind authorised API endpoints (payment proofs, lesson materials, submission files) need the bearer
 * token and the tenant header, which a plain <a href> or <img src> cannot send. These helpers fetch the file
 * with apiClient.blob and hand the browser an object URL instead.
 */

const REVOKE_AFTER_MS = 60_000;

/**
 * Opens (or downloads, when `filename` is given) a protected file.
 * The new tab is opened before the fetch, while the click still counts as a user gesture, so popup blockers
 * let it through; it is closed again if the fetch fails.
 */
export async function openProtectedFile(url: string, filename?: string): Promise<void> {
  const tab = filename ? null : window.open('', '_blank');
  try {
    const blob = await apiClient.blob(url);
    const objectUrl = URL.createObjectURL(blob);
    if (tab) {
      tab.location.href = objectUrl;
    } else {
      const a = document.createElement('a');
      a.href = objectUrl;
      if (filename) a.download = filename;
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), REVOKE_AFTER_MS);
  } catch (err) {
    tab?.close();
    throw err;
  }
}
