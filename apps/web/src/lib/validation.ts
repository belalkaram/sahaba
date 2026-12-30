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
  // Older accounts may hold a code new ones may not (an underscore, a dash at the start): they still sign in.
  return /^[a-z0-9_-]+$/.test(v) ? null : 'اختار مؤسستك من القائمة، أو اكتب رمز الحساب بالإنجليزي مثل almustaqbal.';
}

/** What the account-code field keeps while someone types: only what the API accepts, nothing turned into dashes. */
export function typedAccountCode(value: string): string {
  return value.toLowerCase().replace(/[\s_]+/g, '-').replace(/[^a-z0-9-]/g, '').replace(/-{2,}/g, '-').replace(/^-/, '').slice(0, 40);
}

/** The same rule as the API (TenantSlug) for a new account's code. */
export function newAccountCodeProblem(value: string): string | null {
  if (!value) return 'اكتب كود الحساب بحروف إنجليزية وأرقام، مثل mariam-academy.';
  if (value.length < 3) return 'الكود لا يقل عن ٣ حروف.';
  return /^[a-z0-9][a-z0-9-]*[a-z0-9]$/.test(value) ? null : 'الكود ينتهي بحرف أو رقم، مو بشرطة.';
}
