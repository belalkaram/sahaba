'use client';

import { Can } from '../../../../components/guards/Can';
import { memo } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { TrashIcon } from '@/components/icons';
import type { ExamQuestion } from '@/types';
import { QUESTION_TYPE_LABELS } from '../lib/exam-questions';

interface Props {
  question: ExamQuestion;
  index: number;
  isLast: boolean;
  onMove: (index: number, direction: 'up' | 'down') => void;
  onEdit: (question: ExamQuestion) => void;
  onDelete: (questionId: string) => void;
}

/** One question row in the builder. Memoized: re-renders only when its own question or position changes. */
export const QuestionListItem = memo(function QuestionListItem({ question: q, index, isLast, onMove, onEdit, onDelete }: Props) {
  return (
    <Card className="p-4 flex items-start justify-between gap-4 group hover:border-primary/50 transition-colors">
      <div className="flex items-start gap-3">
        <div className="w-7 h-7 rounded-sm bg-primary/10 text-primary-subtle-fg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5">
          {index + 1}
        </div>
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="neutral">{QUESTION_TYPE_LABELS[q.question_type] ?? QUESTION_TYPE_LABELS.essay}</Badge>
            <span className="text-xs font-bold text-secondary">{q.points} درجات</span>
            {q.bank_id && <Badge variant="info">من البنك</Badge>}
          </div>
          <p className="font-bold text-foreground text-sm leading-relaxed">{q.question_text}</p>
          {q.correct_answer && <p className="text-xs text-primary dark:text-primary font-medium">الإجابة الصحيحة: {q.correct_answer}</p>}
          {q.acceptable_answers && q.acceptable_answers.length > 0 && (
            <p className="text-xs text-secondary">إجابات ثانية مقبولة: {q.acceptable_answers.join(', ')}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <Can permission="exams.update"><button
          onClick={() => onMove(index, 'up')}
          disabled={index === 0}
          className="p-1.5 rounded-sm text-secondary hover:text-foreground disabled:opacity-30"
          title="طلّعه فوق"
        >
          <ChevronUp size={16} strokeWidth={1.75} aria-hidden />
        </button></Can>
        <Can permission="exams.update"><button
          onClick={() => onMove(index, 'down')}
          disabled={isLast}
          className="p-1.5 rounded-sm text-secondary hover:text-foreground disabled:opacity-30"
          title="نزّله تحت"
        >
          <ChevronDown size={16} strokeWidth={1.75} aria-hidden />
        </button></Can>
        <Can permission="exams.update"><button onClick={() => onEdit(q)} className="p-1.5 rounded-sm text-secondary hover:text-primary text-xs font-bold" title="تعديل السؤال">
          تعديل
        </button></Can>
        <Can permission="exams.update"><button onClick={() => onDelete(q.id)} className="p-1.5 rounded-sm text-secondary hover:text-danger text-xs" title="حذف السؤال">
          <TrashIcon className="w-4 h-4" />
        </button></Can>
      </div>
    </Card>
  );
});
