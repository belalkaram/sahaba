'use client';

import { X } from 'lucide-react';
import { addOption, hasOptions, removeOption, renameOption, type QuestionDraft } from '../lib/question-draft';

interface Props {
  draft: QuestionDraft;
  onChange: (next: QuestionDraft) => void;
}

/** The answer part of the question editor; which fields show depends on the question type. */
export function QuestionAnswerFields({ draft, onChange }: Props) {
  const set = (patch: Partial<QuestionDraft>) => onChange({ ...draft, ...patch });

  if (hasOptions(draft.type)) {
    return (
      <div className="space-y-2 border-t border-border pt-3">
        <div className="flex items-center justify-between">
          <label className="font-bold text-secondary">خيارات الإجابة</label>
          <button type="button" onClick={() => onChange(addOption(draft))} className="text-primary hover:underline text-xs font-bold">
            + خيار
          </button>
        </div>
        {draft.options.map((opt, oIdx) => (
          <div key={oIdx} className="flex items-center gap-2">
            <input
              type={draft.type === 'multiple_choice' ? 'radio' : 'checkbox'}
              name="correct_radio"
              checked={draft.correctAnswer === opt}
              onChange={() => set({ correctAnswer: opt })}
              className="text-primary"
              title="هذي الإجابة الصحيحة"
            />
            <input
              type="text"
              value={opt}
              onChange={(e) => onChange(renameOption(draft, oIdx, e.target.value))}
              className="flex-1 px-3 py-1.5 rounded-md border border-border bg-background"
            />
            {draft.options.length > 2 && (
              <button type="button" onClick={() => onChange(removeOption(draft, oIdx))} className="text-danger hover:text-danger p-1" aria-label="إغلاق">
                <X size={16} strokeWidth={1.75} aria-hidden />
              </button>
            )}
          </div>
        ))}
        <p className="text-xs text-secondary">اختار الدائرة جنب الإجابة الصحيحة.</p>
      </div>
    );
  }

  if (draft.type === 'true_false') {
    return (
      <div className="border-t border-border pt-3 space-y-2">
        <label className="font-bold text-secondary">الإجابة الصحيحة:</label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="tf_answer" value="true" checked={draft.correctAnswer === 'true'} onChange={() => set({ correctAnswer: 'true' })} />
            <span>صح</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="radio" name="tf_answer" value="false" checked={draft.correctAnswer === 'false'} onChange={() => set({ correctAnswer: 'false' })} />
            <span>خطأ</span>
          </label>
        </div>
      </div>
    );
  }

  if (draft.type === 'short_answer') {
    return (
      <div className="border-t border-border pt-3 space-y-3">
        <div>
          <label className="block font-bold text-secondary mb-1">الإجابة الصحيحة</label>
          <input
            aria-label="الإجابة الصحيحة"
            type="text"
            value={draft.correctAnswer}
            onChange={(e) => set({ correctAnswer: e.target.value })}
            required
            placeholder="مثلاً: الرياض"
            className="w-full px-3 py-2 rounded-md border border-border bg-background font-bold text-primary"
          />
        </div>
        <div>
          <label className="block font-bold text-secondary mb-1">إجابات ثانية مقبولة (افصلها بفاصلة)</label>
          <input
            aria-label="إجابات ثانية مقبولة (افصلها بفاصلة)"
            type="text"
            value={draft.acceptableAnswers}
            onChange={(e) => set({ acceptableAnswers: e.target.value })}
            placeholder="مثلاً: مدينة الرياض, الرياض العاصمة"
            className="w-full px-3 py-2 rounded-md border border-border bg-background"
          />
          <p className="text-xs text-secondary mt-1">التصحيح ما يهتم بالمسافات الزايدة ولا حالة الحروف.</p>
        </div>
      </div>
    );
  }

  return null;
}
