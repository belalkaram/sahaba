import type { ContentAccessDecision, Course, Lesson } from '../../types';
import type { StudentLessonQuestion } from './lesson-questions-api';
import { formatDateTime, normalizeDigits } from '../../lib/format.ts';

/** `90` -> `1:30`, `3700` -> `1:01:40`. */
export function clockLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** `1:30`, `01:01:40` or plain minutes `5` -> seconds; null when it is not a time. Arabic digits are fine. */
export function parseClock(text: string): number | null {
  const value = normalizeDigits(text).trim();
  if (!/^\d{1,4}(:[0-5]?\d){0,2}$/.test(value)) return null;
  const parts = value.split(':').map(Number);
  if (parts.length === 1) return parts[0] * 60;
  return parts.reduce((sum, part) => sum * 60 + part, 0);
}

/** The API sends lessons that have no unit beside the units; students see them as the last group. */
export function withLooseLessons(course: Course): Course {
  const loose = course.unassigned_lessons;
  if (!loose?.length) return course;
  return {
    ...course,
    modules: [...(course.modules ?? []), { id: 'loose', course_id: course.id, title: course.modules?.length ? 'دروس ثانية' : 'الدروس', sort_order: 9999, status: 'published', lessons: loose }],
  };
}

export interface LessonLock {
  label: string;
  message: string;
  /** Only this kind is solved by buying a package. */
  needsPackage: boolean;
}

/** Why a student cannot open a lesson, in words. */
export function lessonLock(access: ContentAccessDecision | undefined, lesson?: Pick<Lesson, 'available_from'>): LessonLock {
  switch (access?.reason) {
    case 'not_open_yet':
      return {
        label: 'ما فتح للحين',
        message: lesson?.available_from ? `هذا الدرس يفتح ${formatDateTime(lesson.available_from)}.` : 'هذا الدرس ما فتح للحين.',
        needsPackage: false,
      };
    case 'closed':
      return { label: 'انتهى وقته', message: 'انتهى وقت هذا الدرس. إذا تحتاجه كلّم مدرسك.', needsPackage: false };
    case 'previous_unit':
      return { label: 'خلّص الوحدة اللي قبل', message: 'خلّص دروس الوحدة اللي قبل عشان يفتح لك هذا الدرس.', needsPackage: false };
    case 'draft':
      return { label: 'مو منشور', message: 'هذا الدرس مو منشور للحين.', needsPackage: false };
    default:
      return { label: 'يبي باقة', message: 'هذا الدرس يبي له باقة اشتراك سارية. اشترك عشان تقدر تدخله.', needsPackage: true };
  }
}

/** The first question whose moment has come and that was neither answered nor put off. */
export function dueQuestion(questions: StudentLessonQuestion[], position: number, skipped: ReadonlySet<string>, ended = false): StudentLessonQuestion | null {
  return questions.find((q) => !q.answer && !skipped.has(q.id) && (ended || q.at_seconds <= position)) ?? null;
}

export type EmbedKind = 'youtube' | 'vimeo' | 'other';

/** Which player is inside the frame: only the first two tell the page their time. */
export function embedKind(url: string | null | undefined): EmbedKind {
  if (!url) return 'other';
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') return 'youtube';
    return host === 'player.vimeo.com' ? 'vimeo' : 'other';
  } catch {
    return 'other';
  }
}

/** The frame's address with the switch that lets the page hear the player. */
export function trackableUrl(url: string, origin: string): string {
  if (embedKind(url) !== 'youtube') return url;
  const next = new URL(url);
  next.searchParams.set('enablejsapi', '1');
  next.searchParams.set('origin', origin);
  return next.toString();
}
