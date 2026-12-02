import { redirect } from 'next/navigation';

/**
 * F3 / G-3: packages moved to the shared staff area so finance (staff experience) reaches them too,
 * like /teacher/payments. Old links keep working.
 */
export default function AdminPackagesRedirect() {
  redirect('/teacher/packages');
}
