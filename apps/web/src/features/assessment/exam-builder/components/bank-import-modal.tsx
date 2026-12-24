'use client';

import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { formatNumber } from '@/lib/format';
import type { BankImportState } from '../hooks/use-bank-import';

/** "Import from question bank" modal; its state lives in `useBankImport`. */
export function BankImportModal({ state }: { state: BankImportState }) {
  const { isOpen, close, banks, selectedBankId, selectBank, bankQuestions, selectedIds, allSelected, toggleQuestion, toggleAll, importing, importSelected } = state;
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
        <h3 className="text-base font-black text-foreground">استورد من بنك الأسئلة</h3>

        {banks.length === 0 ? (
          <div className="p-8 text-center text-secondary space-y-3">
            <p>للحين ما فيه بنوك أسئلة لهذي المادة.</p>
            <button onClick={close} className="px-4 py-2 rounded-md bg-primary text-primary-fg text-xs font-bold">
              إغلاق
            </button>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-secondary mb-1">اختار بنك الأسئلة:</label>
              <Select className="w-full" aria-label="اختار بنك الأسئلة:" value={selectedBankId} onChange={(e) => selectBank(e.target.value)}>
                {banks.map((b) => (
                  <option className="bg-surface text-fg py-1.5" key={b.id} value={b.id}>
                    {b.title} ({b.questions_count ?? 0} سؤال)
                  </option>
                ))}
              </Select>
            </div>

            <div className="space-y-2 border-t border-border pt-3">
              <div className="flex items-center justify-between font-bold">
                <span>أسئلة البنك ({formatNumber(bankQuestions.length)}):</span>
                <button type="button" onClick={toggleAll} className="text-primary hover:underline">
                  {allSelected ? 'شيل التحديد' : 'حدد الكل'}
                </button>
              </div>

              <div className="max-h-60 overflow-y-auto space-y-2 border border-border p-2 rounded-md">
                {bankQuestions.map((bq) => (
                  <label
                    key={bq.id}
                    className="flex items-start gap-3 p-2.5 rounded-md bg-background hover:bg-muted/50 cursor-pointer border border-transparent hover:border-border"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(bq.id)}
                      onChange={(e) => toggleQuestion(bq.id, e.target.checked)}
                      className="mt-1 rounded-xs text-primary"
                    />
                    <div className="space-y-0.5">
                      <p className="font-bold text-foreground text-xs">{bq.question_text}</p>
                      <div className="flex items-center gap-2 text-xs text-secondary">
                        <span>{bq.question_type}</span>
                        <span>•</span>
                        <span>{bq.points} درجات</span>
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
              <button type="button" onClick={close} className="px-4 py-2 rounded-md border border-border text-secondary hover:text-foreground font-bold">
                إلغاء
              </button>
              <button
                type="button"
                onClick={importSelected}
                disabled={importing || selectedIds.length === 0}
                className="px-5 py-2 rounded-md bg-primary text-primary-fg font-bold hover:bg-primary/90 disabled:opacity-50"
              >
                {importing ? 'نستورد...' : `استيراد (${selectedIds.length}) سؤال للاختبار`}
              </button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
