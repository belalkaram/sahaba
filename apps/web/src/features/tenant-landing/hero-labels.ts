/**
 * The hero's meta line (kind · city · online · offline). The platform sets these per academy
 * (tenants.public_labels, API `labels`); a missing value falls back to the default wording here.
 * Pure on purpose, so it runs in Node tests as well as in the browser.
 */

export const DEFAULT_ONLINE_LABEL = 'أونلاين';
export const DEFAULT_OFFLINE_LABEL = 'أوفلاين';

/** Platform-set labels as the public profile returns them; null or blank = use the default. */
export interface PublicLabelsInput {
  kind?: string | null;
  city?: string | null;
  online?: string | null;
  offline?: string | null;
}

export interface HeroLabels {
  kind: string;
  city: string | null;
  online: string;
  offline: string;
}

function pick(value: string | null | undefined, fallback: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : fallback;
}

/**
 * @param kindDefault  The wording the page would use without a platform label (e.g. "مدرسة").
 * @param cityDefault  The academy's own city field, shown when the platform sets no city label.
 */
export function resolveHeroLabels(
  labels: PublicLabelsInput | null | undefined,
  kindDefault: string,
  cityDefault: string | null,
): HeroLabels {
  return {
    kind: pick(labels?.kind, kindDefault) ?? kindDefault,
    city: pick(labels?.city, cityDefault),
    online: pick(labels?.online, DEFAULT_ONLINE_LABEL) ?? DEFAULT_ONLINE_LABEL,
    offline: pick(labels?.offline, DEFAULT_OFFLINE_LABEL) ?? DEFAULT_OFFLINE_LABEL,
  };
}
