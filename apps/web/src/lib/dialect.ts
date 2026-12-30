/**
 * Saudi / Egyptian wording and currency (ADR-015). Saudi Arabic in the source is the key; the Egyptian
 * catalog is `src/i18n/eg.json`. Kept import-free so `node --test` can load this file directly.
 */
export type Dialect = 'sa' | 'eg';

export const DIALECT_COOKIE = 'lms_dialect';

/** Set by the proxy from the visitor's country; `sa` for everyone outside Egypt and on the server. */
export function currentDialect(): Dialect {
  if (typeof document === 'undefined') return 'sa';
  return /(?:^|;\s*)lms_dialect=eg\b/.test(document.cookie) ? 'eg' : 'sa';
}

export function defaultCurrency(): 'SAR' | 'EGP' {
  return currentDialect() === 'eg' ? 'EGP' : 'SAR';
}

/** «ر.س» / «ج.م» for a record's own currency; the visitor's currency when the record has none. */
export function currencyLabel(currency?: string | null): string {
  const code = currency || defaultCurrency();
  return code === 'SAR' ? 'ر.س' : code === 'EGP' ? 'ج.م' : code;
}

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim();
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Exact strings first, then templates (`{0}` = a value). Text that is not in the catalog is returned
 * unchanged, so names and content typed by users are never rewritten.
 */
export function createTranslator(catalog: Record<string, string>): (text: string) => string {
  const exact = new Map<string, string>();
  const templates: { anchor: string; pattern: RegExp; holes: number[]; out: string }[] = [];

  for (const [sa, eg] of Object.entries(catalog)) {
    exact.set(sa, eg);
    if (!/\{\d+\}/.test(sa)) continue;
    const parts = sa.split(/\{(\d+)\}/);
    const literals = parts.filter((_, i) => i % 2 === 0);
    const anchor = literals.reduce((a, b) => (b.length > a.length ? b : a), '');
    // Too little fixed text would match unrelated sentences.
    if (literals.join('').replace(/[^\u0621-\u064A]/g, '').length < 3) continue;
    templates.push({
      anchor,
      pattern: new RegExp(`^${parts.map((p, i) => (i % 2 ? '(.*?)' : escapeRegex(p))).join('')}$`),
      holes: parts.filter((_, i) => i % 2 === 1).map(Number),
      out: eg,
    });
  }
  // The most specific template wins.
  templates.sort((a, b) => b.pattern.source.length - a.pattern.source.length);

  const lookup = (key: string, depth: number): string | undefined => {
    const hit = exact.get(key);
    if (hit !== undefined) return hit;
    if (depth > 2) return undefined;
    for (const t of templates) {
      if (!key.includes(t.anchor)) continue;
      const match = t.pattern.exec(key);
      if (!match) continue;
      const values = new Map(t.holes.map((hole, i) => [hole, lookup(match[i + 1], depth + 1) ?? match[i + 1]]));
      return t.out.replace(/\{(\d+)\}/g, (_, n) => values.get(Number(n)) ?? '');
    }
    return undefined;
  };

  return (text) => {
    if (!/[\u0621-\u064A]/.test(text)) return text;
    const key = normalize(text);
    const found = lookup(key, 0);
    if (found === undefined) return text;
    return `${/^\s*/.exec(text)![0]}${found}${/\s*$/.exec(text)![0]}`;
  };
}
