/**
 * Pure helpers for the exam builder's question editor: the draft shape,
 * the draft <-> question mapping and the payload sent to the API.
 * No React here, so the rules are unit-tested in `tests/exam-builder.test.ts`.
 */
import type { ExamQuestion } from '@/types';
import type { CreateQuestionPayload } from '@/lib/assessment-api';

export type QuestionType = ExamQuestion['question_type'];

/** What the teacher is typing in the question modal, before it is saved. */
export interface QuestionDraft {
  text: string;
  type: QuestionType;
  points: number;
  options: string[];
  correctAnswer: string;
  /** Comma-separated, as typed. */
  acceptableAnswers: string;
  explanation: string;
  modelAnswer: string;
}

export function newQuestionDraft(): QuestionDraft {
  return {
    text: '',
    type: 'multiple_choice',
    points: 10,
    options: ['الخيار الأول', 'الخيار الثاني', 'الخيار الثالث'],
    correctAnswer: 'الخيار الأول',
    acceptableAnswers: '',
    explanation: '',
    modelAnswer: '',
  };
}

export function draftFromQuestion(q: ExamQuestion): QuestionDraft {
  return {
    text: q.question_text,
    type: q.question_type,
    points: q.points,
    options: q.options && q.options.length > 0 ? q.options : ['نعم', 'لا'],
    correctAnswer: q.correct_answer || '',
    acceptableAnswers: q.acceptable_answers ? q.acceptable_answers.join(', ') : '',
    explanation: q.explanation || '',
    modelAnswer: q.model_answer || '',
  };
}

/** Choice questions carry an options list. */
export function hasOptions(type: QuestionType): boolean {
  return type === 'multiple_choice' || type === 'multiple_select';
}

/** Auto-graded single-answer questions carry a correct answer. */
export function hasCorrectAnswer(type: QuestionType): boolean {
  return type === 'true_false' || type === 'multiple_choice' || type === 'short_answer';
}

/** A question can be saved only when it has text. */
export function canSubmitQuestion(draft: QuestionDraft): boolean {
  return draft.text.trim() !== '';
}

export function parseAcceptableAnswers(raw: string): string[] | undefined {
  return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : undefined;
}

/**
 * The API payload for a draft. On update an empty model answer is sent as ''
 * (it clears the stored one); on create it is left out.
 */
export function toQuestionPayload(draft: QuestionDraft, mode: 'create' | 'update'): CreateQuestionPayload {
  return {
    question_text: draft.text,
    question_type: draft.type,
    points: draft.points,
    options: hasOptions(draft.type) ? draft.options : undefined,
    correct_answer: hasCorrectAnswer(draft.type) ? draft.correctAnswer : undefined,
    acceptable_answers: parseAcceptableAnswers(draft.acceptableAnswers),
    explanation: draft.explanation || undefined,
    model_answer: mode === 'update' ? draft.modelAnswer : draft.modelAnswer || undefined,
  };
}

export function addOption(draft: QuestionDraft): QuestionDraft {
  return { ...draft, options: [...draft.options, `الخيار ${draft.options.length + 1}`] };
}

/** Renaming the option that is marked correct keeps it marked correct. */
export function renameOption(draft: QuestionDraft, index: number, value: string): QuestionDraft {
  const previous = draft.options[index];
  const options = [...draft.options];
  options[index] = value;
  return { ...draft, options, correctAnswer: draft.correctAnswer === previous ? value : draft.correctAnswer };
}

export function removeOption(draft: QuestionDraft, index: number): QuestionDraft {
  return { ...draft, options: draft.options.filter((_, i) => i !== index) };
}
