/**
 * Pure helpers over the exam's question list: totals, publish readiness,
 * reordering, and display labels.
 */
import type { Exam, ExamQuestion } from '@/types';
import type { BadgeVariant } from '@/components/ui/badge';
import type { QuestionType } from './question-draft';

export function totalPoints(questions: readonly Pick<ExamQuestion, 'points'>[]): number {
  return questions.reduce((sum, q) => sum + Number(q.points), 0);
}

/** Same rule the API enforces: at least one question and a positive total. */
export function canPublishExam(questionCount: number, points: number): boolean {
  return questionCount >= 1 && points > 0;
}

/** Swaps a question with its neighbour; `null` when the move would leave the list. */
export function moveQuestion<T>(questions: readonly T[], index: number, direction: 'up' | 'down'): T[] | null {
  const target = direction === 'up' ? index - 1 : index + 1;
  if (target < 0 || target >= questions.length) return null;
  const reordered = [...questions];
  reordered[index] = questions[target];
  reordered[target] = questions[index];
  return reordered;
}

export function toReorderItems(questions: readonly Pick<ExamQuestion, 'id'>[]): { id: string; sort_order: number }[] {
  return questions.map((q, idx) => ({ id: q.id, sort_order: idx + 1 }));
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  multiple_choice: 'اختيار من متعدد',
  multiple_select: 'اختيار متعدد الإجابات',
  true_false: 'صح / خطأ',
  short_answer: 'إجابة قصيرة',
  essay: 'سؤال مقالي',
};

export function examStatusBadge(status: Exam['status']): { variant: BadgeVariant; label: string } {
  switch (status) {
    case 'published':
      return { variant: 'success', label: 'منشور' };
    case 'closed':
      return { variant: 'warning', label: 'مغلق' };
    case 'archived':
      return { variant: 'danger', label: 'مؤرشف' };
    default:
      return { variant: 'neutral', label: 'مسودة' };
  }
}
