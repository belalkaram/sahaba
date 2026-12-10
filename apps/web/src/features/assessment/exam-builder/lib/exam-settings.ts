/**
 * Pure helpers for the exam settings form: the draft shape and its mapping
 * from the loaded exam and to the update payload.
 */
import type { Exam } from '@/types';
import type { CreateExamPayload } from '@/lib/assessment-api';

export type ShowResults = NonNullable<Exam['show_results']>;

export interface ExamSettingsDraft {
  title: string;
  description: string;
  durationMinutes: number;
  maxAttempts: number;
  passingScore: number | '';
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showResults: ShowResults;
  /** `YYYY-MM-DDTHH:mm` (local), or '' when not set. */
  opensAt: string;
  closesAt: string;
  splitSessions: boolean;
}

export const DEFAULT_SETTINGS_DRAFT: ExamSettingsDraft = {
  title: '',
  description: '',
  durationMinutes: 60,
  maxAttempts: 1,
  passingScore: '',
  shuffleQuestions: false,
  shuffleOptions: false,
  showResults: 'after_publish',
  opensAt: '',
  closesAt: '',
  splitSessions: false,
};

export function settingsDraftFromExam(ex: Exam): ExamSettingsDraft {
  return {
    title: ex.title,
    description: ex.description || '',
    durationMinutes: ex.duration_minutes || 60,
    maxAttempts: ex.max_attempts || 1,
    passingScore: ex.passing_score ?? '',
    shuffleQuestions: Boolean(ex.shuffle_questions),
    shuffleOptions: Boolean(ex.shuffle_options),
    showResults: ex.show_results || 'after_publish',
    opensAt: ex.opens_at ? ex.opens_at.slice(0, 16) : '',
    closesAt: ex.closes_at ? ex.closes_at.slice(0, 16) : '',
    splitSessions: Boolean(ex.allow_split_sessions),
  };
}

export function toExamSettingsPayload(d: ExamSettingsDraft): Partial<CreateExamPayload> {
  return {
    title: d.title,
    description: d.description || undefined,
    duration_minutes: Number(d.durationMinutes),
    max_attempts: Number(d.maxAttempts),
    passing_score: d.passingScore !== '' ? Number(d.passingScore) : undefined,
    shuffle_questions: d.shuffleQuestions,
    shuffle_options: d.shuffleOptions,
    show_results: d.showResults,
    opens_at: d.opensAt ? new Date(d.opensAt).toISOString() : undefined,
    closes_at: d.closesAt ? new Date(d.closesAt).toISOString() : undefined,
    allow_split_sessions: d.splitSessions,
  };
}

/** Split sessions need an explicit window so students know the period. */
export function needsSplitWindowWarning(d: Pick<ExamSettingsDraft, 'splitSessions' | 'opensAt' | 'closesAt'>): boolean {
  return d.splitSessions && !(d.opensAt && d.closesAt);
}
