/** Matching for the academy picker. Import-free so `node --test` can load this file directly. */

export interface AcademyOption {
  slug: string;
  name: string;
}

/** Same word, however it is typed: hamza forms, taa marbuta, alef maqsura, diacritics and case do not matter. */
export function foldName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

/** Options containing the text in their name or code; those starting with it come first. */
export function matchAcademies<T extends AcademyOption>(options: T[], text: string): T[] {
  const q = foldName(text);
  if (!q) return options;
  const rank = (o: T) => (foldName(o.name).startsWith(q) || o.slug.startsWith(q) ? 0 : 1);
  return options.filter((o) => foldName(o.name).includes(q) || o.slug.includes(q)).sort((a, b) => rank(a) - rank(b));
}

/** The code of the one academy whose full name or code was typed. Two academies with one name give null. */
export function exactAcademy(options: AcademyOption[], text: string): string | null {
  const q = foldName(text);
  if (!q) return null;
  const bySlug = options.find((o) => o.slug === q);
  if (bySlug) return bySlug.slug;
  const byName = options.filter((o) => foldName(o.name) === q);
  return byName.length === 1 ? byName[0].slug : null;
}
