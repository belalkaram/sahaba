'use client';

import { memo } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { ClockIcon, ShieldIcon } from '@/components/icons';
import type { ExamQuestion } from '@/types';

const choiceRow = 'flex items-center gap-3 p-3 rounded-md border border-border hover:bg-background cursor-pointer';
const trueFalseRow = 'flex-1 flex items-center justify-center gap-2 p-3 rounded-md border border-border hover:bg-background cursor-pointer font-bold text-sm';

/** One question as the student sees it (inputs are inert). */
const PreviewQuestionCard = memo(function PreviewQuestionCard({ question: q, number }: { question: ExamQuestion; number: number }) {
  return (
    <Card className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-secondary">السؤال {number}</span>
        <Badge variant="neutral">{q.points} درجات</Badge>
      </div>
      <p className="font-bold text-foreground text-base">{q.question_text}</p>

      {q.question_type === 'multiple_choice' && (
        <div className="space-y-2 pt-2">
          {q.options?.map((opt, oIdx) => (
            <label key={oIdx} className={choiceRow}>
              <input type="radio" name={`preview_${q.id}`} className="text-primary focus:ring-primary" />
              <span className="text-sm font-medium">{opt}</span>
            </label>
          ))}
        </div>
      )}

      {q.question_type === 'multiple_select' && (
        <div className="space-y-2 pt-2">
          {q.options?.map((opt, oIdx) => (
            <label key={oIdx} className={choiceRow}>
              <input type="checkbox" className="rounded-xs text-primary focus:ring-primary" />
              <span className="text-sm font-medium">{opt}</span>
            </label>
          ))}
        </div>
      )}

      {q.question_type === 'true_false' && (
        <div className="flex gap-4 pt-2">
          <label className={trueFalseRow}>
            <input type="radio" name={`preview_${q.id}`} />
            <span>صح</span>
          </label>
          <label className={trueFalseRow}>
            <input type="radio" name={`preview_${q.id}`} />
            <span>خطأ</span>
          </label>
        </div>
      )}

      {q.question_type === 'short_answer' && (
        <div className="pt-2">
          <input
            type="text"
            placeholder="اكتب إجابتك هنا..."
            className="w-full px-4 py-2.5 rounded-lg border border-border bg-background text-sm"
            disabled
          />
        </div>
      )}

      {q.question_type === 'essay' && (
        <div className="pt-2">
          <textarea
            rows={4}
            placeholder="اكتب إجابتك بالتفصيل هنا..."
            className="w-full p-3 rounded-lg border border-border bg-background text-sm"
            disabled
          ></textarea>
        </div>
      )}
    </Card>
  );
});

interface Props {
  questions: ExamQuestion[];
  /** The duration in the settings form (unsaved edits included). */
  durationMinutes: number;
  onExit: () => void;
}

/** "Student preview" mode: the questions, the timer and the question map. */
export const ExamPreview = memo(function ExamPreview({ questions, durationMinutes, onExit }: Props) {
  return (
    <div className="space-y-6">
      <div className="bg-warning/10 border border-warning/20 p-4 rounded-xl text-warning dark:text-warning flex items-center justify-between">
        <div className="flex items-center gap-3">
          <ShieldIcon className="w-6 h-6 shrink-0" />
          <div>
            <p className="font-bold text-sm">معاينة الطالب</p>
            <p className="text-xs opacity-90">كذا يشوف الطالب الاختبار، مع المؤقت وترتيب الأسئلة.</p>
          </div>
        </div>
        <button onClick={onExit} className="text-xs font-bold underline">
          ارجع للتعديل
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-4">
          {questions.map((q, idx) => (
            <PreviewQuestionCard key={q.id} question={q} number={idx + 1} />
          ))}
        </div>

        <div className="space-y-4">
          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-2 text-primary font-bold text-sm">
              <ClockIcon className="w-5 h-5" />
              <span>الوقت الباقي: {durationMinutes}:00</span>
            </div>
            <div className="border-t border-border pt-3">
              <p className="text-xs text-secondary mb-2">خريطة الأسئلة:</p>
              <div className="grid grid-cols-5 gap-2">
                {questions.map((_, i) => (
                  <div key={i} className="h-8 rounded-sm bg-background border border-border flex items-center justify-center text-xs font-bold">
                    {i + 1}
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
});
