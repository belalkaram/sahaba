'use client';

import { useState, type FormEvent } from 'react';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import type { ExamQuestion } from '@/types';
import { EMPTY_MEDIA_CHANGES, QuestionMediaFields, type MediaChanges } from '../../question-media-fields';
import { canSubmitQuestion, draftFromQuestion, newQuestionDraft, type QuestionDraft, type QuestionType } from '../lib/question-draft';
import { QuestionAnswerFields } from './question-answer-fields';

interface Props {
  /** The question being edited, or `null` for a new one. */
  question: ExamQuestion | null;
  onCancel: () => void;
  /** Persists the draft; resolves `true` when the modal should close. */
  onSave: (question: ExamQuestion | null, draft: QuestionDraft, media: MediaChanges) => Promise<boolean>;
}

const label = 'block font-bold text-secondary mb-1';

/**
 * Add / edit question modal. It owns its draft, so typing re-renders only the
 * modal; the builder hears about it once, on save. Mount it only while open
 * (with a `key` per question) so every opening starts from a fresh draft.
 */
export function QuestionEditorModal({ question, onCancel, onSave }: Props) {
  const [draft, setDraft] = useState<QuestionDraft>(() => (question ? draftFromQuestion(question) : newQuestionDraft()));
  const [media, setMedia] = useState<MediaChanges>(EMPTY_MEDIA_CHANGES);
  const set = (patch: Partial<QuestionDraft>) => setDraft((prev) => ({ ...prev, ...patch }));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmitQuestion(draft)) return;
    if (await onSave(question, draft, media)) onCancel();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <Card className="w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <h3 className="text-base font-black text-foreground">{question ? 'تعديل السؤال' : 'سؤال جديد'}</h3>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={label}>نوع السؤال</label>
              <Select className="w-full" aria-label="نوع السؤال" value={draft.type} onChange={(e) => set({ type: e.target.value as QuestionType })}>
                <option className="bg-surface text-fg py-1.5" value="multiple_choice">اختيار من متعدد (إجابة وحدة)</option>
                <option className="bg-surface text-fg py-1.5" value="multiple_select">اختيار متعدد الإجابات</option>
                <option className="bg-surface text-fg py-1.5" value="true_false">صح أو خطأ</option>
                <option className="bg-surface text-fg py-1.5" value="short_answer">إجابة قصيرة (تصحيح تلقائي)</option>
                <option className="bg-surface text-fg py-1.5" value="essay">سؤال مقالي (تصححه أنت)</option>
              </Select>
            </div>
            <div>
              <label className={label}>الدرجة</label>
              <input
                aria-label="الدرجة"
                type="number"
                min={1}
                value={draft.points}
                onChange={(e) => set({ points: Number(e.target.value) })}
                required
                className="w-full px-3 py-2 rounded-md border border-border bg-background font-bold"
              />
            </div>
          </div>

          <div>
            <label className={label}>نص السؤال</label>
            <textarea
              aria-label="نص السؤال"
              rows={3}
              value={draft.text}
              onChange={(e) => set({ text: e.target.value })}
              required
              placeholder="اكتب السؤال هنا..."
              className="w-full p-3 rounded-md border border-border bg-background text-sm"
            ></textarea>
          </div>

          <QuestionAnswerFields draft={draft} onChange={setDraft} />

          <div className="border-t border-border pt-3">
            <label className={label}>شرح الإجابة للطلاب (يطلع بعد نشر النتايج)</label>
            <textarea
              aria-label="شرح الإجابة للطلاب (يطلع بعد نشر النتايج)"
              rows={2}
              value={draft.explanation}
              onChange={(e) => set({ explanation: e.target.value })}
              placeholder="اكتب شرح الحل هنا..."
              className="w-full p-2.5 rounded-md border border-border bg-background"
            ></textarea>
          </div>

          <div className="border-t border-border pt-3">
            <label className={label}>الحل النموذجي (ما يشوفه الطالب إلا إذا سمحت له)</label>
            <textarea
              aria-label="الحل النموذجي"
              rows={3}
              value={draft.modelAnswer}
              onChange={(e) => set({ modelAnswer: e.target.value })}
              placeholder="اكتب الحل أو خطواته..."
              className="w-full p-2.5 rounded-md border border-border bg-background"
            ></textarea>
          </div>

          <QuestionMediaFields
            value={media}
            onChange={setMedia}
            hasImage={Boolean(question?.has_image)}
            hasModelImage={Boolean(question?.has_model_answer_image)}
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
            <button type="button" onClick={onCancel} className="px-4 py-2 rounded-md border border-border text-secondary hover:text-foreground font-bold">
              إلغاء
            </button>
            <button type="submit" className="px-5 py-2 rounded-md bg-primary text-primary-fg font-bold hover:bg-primary/90">
              احفظ السؤال
            </button>
          </div>
        </form>
      </Card>
    </div>
  );
}
