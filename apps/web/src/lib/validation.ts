/**
 * Instant form feedback. The API stays the authority; these rules never accept less than it needs
 * and only reject what it would reject or what is clearly a typo.
 */

// Kept import-free so `node --test` can load this file directly.
const toAsciiDigits = (v: string) => v.replace(/[\u0660-\u0669\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) & 0xf));

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function emailProblem(value: string): string | null {
  const v = value.trim();
  if (!v) return 'اكتب بريدك الإلكتروني.';
  return EMAIL.test(v) ? null : 'البريد الإلكتروني مو صحيح، مثال: name@example.com';
}

/** Optional-or-required phone: digits (Arabic digits accepted) with an optional +, 8 to 15 long. */
export function phoneProblem(value: string): string | null {
  const v = toAsciiDigits(value.trim()).replace(/[\s()-]/g, '');
  if (!v) return null;
  return /^\+?\d{8,15}$/.test(v) ? null : 'رقم الجوال مو صحيح، مثال: 0501234567 أو ‎+966501234567';
}

/** Login identifier: an email address or a mobile number. */
export function identifierProblem(value: string): string | null {
  const v = value.trim();
  if (!v) return 'اكتب بريدك الإلكتروني أو رقم جوالك.';
  if (v.includes('@')) return emailProblem(v);
  return phoneProblem(v);
}

/** Parent portal: a child's mobile, or the student code (letters, digits, dashes). */
export function childIdentifierProblem(value: string): string | null {
  const v = value.trim();
  if (!v) return 'اكتب رقم جوال ابنك أو كود الطالب.';
  if (/[a-z]/i.test(v)) return /^[a-z0-9-]+$/i.test(v) ? null : 'كود الطالب مو صحيح، مثال: STU-AB12CD';
  return phoneProblem(v);
}

/** Account code (tenant slug). */
export function accountCodeProblem(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (!v) return 'اختار مؤسستك أو اكتب رمز الحساب.';
  return /^[a-z0-9][a-z0-9-]*$/.test(v) ? null : 'اختار مؤسستك من القائمة، أو اكتب رمز الحساب بالإنجليزي مثل almustaqbal.';
}
