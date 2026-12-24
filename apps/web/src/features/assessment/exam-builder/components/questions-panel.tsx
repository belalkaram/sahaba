'use client';

import { Can } from '../../../../components/guards/Can';
import { memo } from 'react';
import { Card } from '@/components/ui/card';
import { BookOpenIcon, FileTextIcon, PlusIcon } from '@/components/icons';
import { formatNumber } from '@/lib/format';
import type { ExamQuestion } from '@/types';
import { QuestionListItem } from './question-list-item';

interface Props {
  questions: ExamQuestion[];
  totalPoints: number;
  onAddQuestion: () => void;
  onImportFromBank: () => void;
  onMove: (index: number, direction: 'up' | 'down') => void;
  onEdit: (question: ExamQuestion) => void;
  onDelete: (questionId: string) => void;
}

/**
 * The builder's question column: count + total, add / import actions and the
 * list. Memoized with stable callbacks, so typing in the settings form or the
 * question modal does not re-render it.
 */
export const QuestionsPanel = memo(function QuestionsPanel({
  questions,
  totalPoints,
  onAddQuestion,
  onImportFromBank,
  onMove,
  onEdit,
  onDelete,
}: Props) {
  return (
    <div className="lg:col-span-2 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-foreground">أسئلة الاختبار ({formatNumber(questions.length)})</h2>
          <p className="text-xs text-secondary">مجموع الدرجات: {totalPoints} درجة</p>
        </div>

        <div className="flex items-center gap-2">
          <Can permission="exams.update"><button
            onClick={onImportFromBank}
            className="px-3 py-1.5 rounded-md text-xs font-bold border border-primary/40 text-primary-subtle-fg hover:bg-primary/5 flex items-center gap-1.5 transition-colors"
          >
            <BookOpenIcon className="w-4 h-4" />
            استيراد من بنك الأسئلة
          </button></Can>
          <Can permission="exams.update"><button
            onClick={onAddQuestion}
            className="px-3.5 py-1.5 rounded-md text-xs font-bold bg-primary text-primary-fg hover:bg-primary/90 flex items-center gap-1.5 transition-colors shadow-sm"
          >
            <PlusIcon className="w-4 h-4" />
            سؤال جديد
          </button></Can>
        </div>
      </div>

      {questions.length === 0 ? (
        <Card className="p-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-primary/10 text-primary-subtle-fg flex items-center justify-center mx-auto">
            <FileTextIcon className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-foreground text-sm">للحين ما فيه أسئلة</h3>
            <p className="text-xs text-secondary mt-1">ضيف أسئلة جديدة أو استورد من بنك أسئلة المادة وابدأ.</p>
          </div>
          <div className="flex items-center justify-center gap-3">
            <Can permission="exams.update"><button onClick={onAddQuestion} className="px-4 py-2 rounded-md bg-primary text-primary-fg text-xs font-bold">
              ضيف أول سؤال
            </button></Can>
            <Can permission="exams.update"><button onClick={onImportFromBank} className="px-4 py-2 rounded-md border border-border text-xs font-bold hover:bg-background">
              استيراد من البنك
            </button></Can>
          </div>
        </Card>
      ) : (
        <div className="space-y-3">
          {questions.map((q, idx) => (
            <QuestionListItem
              key={q.id}
              question={q}
              index={idx}
              isLast={idx === questions.length - 1}
              onMove={onMove}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
});
