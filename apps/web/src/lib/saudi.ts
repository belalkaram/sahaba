/**
 * Saudi and Egyptian input helpers. The API validates the same rules (SaudiRules / EgyptRules);
 * these only give the applicant instant feedback.
 */
import { normalizeDigits } from './format.ts';

/**
 * Canonical mobile: Saudi 05XXXXXXXX (from 05…, 5…, 966…) or Egyptian 01XXXXXXXXX (from 01…, 20…);
 * Arabic digits accepted; null if invalid.
 */
export function normalizeMobile(value: string): string | null {
  let d = normalizeDigits(value).replace(/^\+/, '');
  if (d.startsWith('00966')) d = d.slice(5);
  else if (d.startsWith('966')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  if (/^5\d{8}$/.test(d)) return `0${d}`;
  const eg = normalizeDigits(value).replace(/^\+/, '').replace(/^(0020|20)/, '').replace(/^0/, '');
  return /^1[0125]\d{8}$/.test(eg) ? `0${eg}` : null;
}

/** National ID (1…) or iqama (2…): 10 digits plus the checksum. */
export function isValidNationalId(value: string): boolean {
  const id = normalizeDigits(value);
  if (/^[23]\d{13}$/.test(id)) return isValidBirthDate(id);
  if (!/^[12]\d{9}$/.test(id)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let digit = Number(id[i]);
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** The date inside an Egyptian national ID: century digit, then YYMMDD. */
function isValidBirthDate(id: string): boolean {
  const year = (id[0] === '2' ? 1900 : 2000) + Number(id.slice(1, 3));
  const month = Number(id.slice(3, 5));
  const day = Number(id.slice(5, 7));
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'كلمة المرور يجب ألا تقل عن ٨ أحرف.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'كلمة المرور يجب أن تحتوي على حروف وأرقام.';
  return null;
}

/** 0–4 strength for the meter (length + character variety). */
export function passwordStrength(password: string): number {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password) || (/[a-z]/.test(password) && /[A-Z]/.test(password))) score++;
  return score;
}
