'use client';

import { Can } from '../../../../components/guards/Can';
import { memo, type FormEvent } from 'react';
import { Card } from '@/components/ui/card';
import { DatePicker } from '@/components/ui/date-picker';
import { Select } from '@/components/ui/select';
import { formatNumber } from '@/lib/format';
import { needsSplitWindowWarning, type ExamSettingsDraft, type ShowResults } from '../lib/exam-settings';

interface Props {
  draft: ExamSettingsDraft;
  saving: boolean;
  onChange: (patch: Partial<ExamSettingsDraft>) => void;
  onSubmit: (draft: ExamSettingsDraft) => void;
}

const label = 'block font-bold text-secondary mb-1';
const input = 'w-full px-3 py-2 rounded-md border border-border bg-background';

/**
 * Exam settings sidebar form. The draft itself is held by the builder hook,
 * not here, because it must survive the switch to student preview (which
 * unmounts this form) and because the preview and checklist show the
 * unsaved duration.
 */
export const ExamSettingsForm = memo(function ExamSettingsForm({ draft, saving, onChange, onSubmit }: Props) {
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(draft);
  };

  return (
    <Card className="p-5 space-y-4">
      <h3 className="font-bold text-foreground text-sm border-b border-border pb-2">إعدادات الاختبار</h3>

      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div>
          <label className={label}>عنوان الاختبار</label>
          <input aria-label="عنوان الاختبار" type="text" value={draft.title} onChange={(e) => onChange({ title: e.target.value })} required className={`${input} font-medium`} />
        </div>

        <div>
          <label className={label}>التعليمات</label>
          <textarea
            aria-label="التعليمات"
            rows={2}
            value={draft.description}
            onChange={(e) => onChange({ description: e.target.value })}
            className="w-full p-2.5 rounded-md border border-border bg-background"
          ></textarea>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={label}>المدة (بالدقايق)</label>
            <input
              aria-label="المدة (بالدقايق)"
              type="number"
              min={1}
              value={draft.durationMinutes}
              onChange={(e) => onChange({ durationMinutes: Number(e.target.value) })}
              className={`${input} font-medium`}
            />
          </div>
          <div>
            <label className={label}>أقصى عدد محاولات</label>
            <input
              aria-label="أقصى عدد محاولات"
              type="number"
              min={1}
              max={10}
              value={draft.maxAttempts}
              onChange={(e) => onChange({ maxAttempts: Number(e.target.value) })}
              className={`${input} font-medium`}
            />
          </div>
        </div>

        <div>
          <label className={label}>درجة النجاح (اختياري)</label>
          <input
            aria-label="درجة النجاح (اختياري)"
            type="number"
            min={0}
            value={draft.passingScore}
            onChange={(e) => onChange({ passingScore: e.target.value === '' ? '' : Number(e.target.value) })}
            className={input}
            placeholder="مثلاً: 50"
          />
        </div>

        <div className="border-t border-border pt-3 space-y-2">
          <label className="flex items-center gap-2 cursor-pointer font-medium">
            <input type="checkbox" checked={draft.shuffleQuestions} onChange={(e) => onChange({ shuffleQuestions: e.target.checked })} className="rounded-xs text-primary" />
            <span>لخبط ترتيب الأسئلة لكل طالب</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer font-medium">
            <input type="checkbox" checked={draft.shuffleOptions} onChange={(e) => onChange({ shuffleOptions: e.target.checked })} className="rounded-xs text-primary" />
            <span>لخبط ترتيب الخيارات</span>
          </label>
        </div>

        <div className="border-t border-border pt-3">
          <label className={label}>متى يشوف الطلاب نتايجهم؟</label>
          <Select
            className="w-full"
            aria-label="متى يشوف الطلاب نتايجهم؟"
            value={draft.showResults}
            onChange={(e) => onChange({ showResults: e.target.value as ShowResults })}
          >
            <option className="bg-surface text-fg py-1.5" value="after_publish">بعد ما تنشر الدرجات</option>
            <option className="bg-surface text-fg py-1.5" value="after_submit">على طول بعد التسليم</option>
            <option className="bg-surface text-fg py-1.5" value="never">المجموع بس، بدون تفاصيل</option>
          </Select>
        </div>

        <div className="border-t border-border pt-3 grid grid-cols-1 gap-2">
          <div>
            <label className={label}>متى يفتح (اختياري)</label>
            <DatePicker withTime aria-label="متى يفتح (اختياري)" value={draft.opensAt} onChange={(e) => onChange({ opensAt: e.target.value })} />
          </div>
          <div>
            <label className={label}>متى يقفل</label>
            <DatePicker withTime aria-label="متى يقفل" value={draft.closesAt} onChange={(e) => onChange({ closesAt: e.target.value })} />
          </div>
        </div>

        <div className="border-t border-border pt-3 space-y-1.5">
          <label className="flex items-start gap-2 font-bold text-secondary">
            <input type="checkbox" checked={draft.splitSessions} onChange={(e) => onChange({ splitSessions: e.target.checked })} className="mt-0.5" />
            <span>يقدر يحلّه على أكثر من جلسة</span>
          </label>
          <p className="text-fg-muted leading-relaxed">
            الطالب يقدر يوزّع مدة الاختبار ({formatNumber(Number(draft.durationMinutes))} دقيقة) على كذا جلسة بين وقت الفتح والقفل، وما ينحسب إلا الوقت اللي تكون فيه صفحة الاختبار مفتوحة.
            {needsSplitWindowWarning(draft) && <strong className="block text-warning">حدد وقت الفتح والقفل عشان تكون الفترة واضحة للطلاب.</strong>}
          </p>
        </div>

        <Can permission="exams.update"><button
          type="submit"
          disabled={saving}
          className="w-full py-2.5 rounded-md bg-primary text-primary-fg font-bold text-xs hover:bg-primary/90 transition-colors shadow-sm disabled:opacity-50"
        >
          {saving ? 'نحفظ...' : 'احفظ الإعدادات'}
        </button></Can>
      </form>
    </Card>
  );
});
