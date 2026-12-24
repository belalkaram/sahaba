import type { BadgeVariant } from '../../components/ui/badge';
import type { AttendanceStatus, StudyMode } from '../../lib/attendance-api';
import type { ClassSession } from '../../types';

export const SESSION_STATUS: Record<ClassSession['status'], { label: string; variant: BadgeVariant }> = {
  scheduled: { label: 'مجدولة', variant: 'warning' },
  in_progress: { label: 'شغّالة الحين', variant: 'success' },
  completed: { label: 'منتهية', variant: 'neutral' },
  cancelled: { label: 'ملغاة', variant: 'danger' },
};

export const ATTENDANCE_STATUS: Record<AttendanceStatus, { label: string; variant: BadgeVariant }> = {
  present: { label: 'حاضر', variant: 'success' },
  late: { label: 'متأخر', variant: 'warning' },
  absent: { label: 'غائب', variant: 'danger' },
  excused: { label: 'بعذر', variant: 'info' },
};

export const ATTENDANCE_STATUSES = Object.keys(ATTENDANCE_STATUS) as AttendanceStatus[];

export const STUDY_MODES: { value: StudyMode; label: string }[] = [
  { value: 'offline', label: 'أوفلاين' },
  { value: 'online', label: 'أونلاين' },
  { value: 'both', label: 'أوفلاين وأونلاين' },
];

/** An instant as the 'YYYY-MM-DDTHH:mm' Riyadh value the date picker edits; the API reads it back as Riyadh time. */
export function toAcademyInput(value: string | Date | null | undefined): string {
  if (!value) return '';
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Riyadh', dateStyle: 'short', timeStyle: 'short' })
    .format(new Date(value))
    .replace(' ', 'T');
}

/** Today in Riyadh, 'YYYY-MM-DD'. */
export function academyToday(): string {
  return toAcademyInput(new Date()).slice(0, 10);
}
