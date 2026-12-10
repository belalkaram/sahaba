'use client';

import { useCallback, useState } from 'react';
import { assessmentApi } from '@/lib/assessment-api';
import type { BankQuestion, QuestionBank } from '@/types';
import { useToast } from '@/components/ui/toast';

interface Options {
  courseId: string;
  examId: string;
  banks: QuestionBank[];
  /** Runs after a successful import, with the number of imported questions. */
  onImported: (count: number) => Promise<void> | void;
}

/**
 * State of the "import from question bank" modal. The chosen bank and the
 * selection survive closing and reopening the modal.
 */
export function useBankImport({ courseId, examId, banks, onImported }: Options) {
  const toast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedBankId, setSelectedBankId] = useState('');
  const [bankQuestions, setBankQuestions] = useState<BankQuestion[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [importing, setImporting] = useState(false);

  const loadBankQuestions = useCallback(
    async (bankId: string) => {
      try {
        const res = await assessmentApi.getQuestionBank(courseId, bankId);
        setBankQuestions(res.questions ?? []);
        setSelectedIds([]);
      } catch {
        setBankQuestions([]);
      }
    },
    [courseId],
  );

  const open = useCallback(() => {
    setIsOpen(true);
    if (banks.length > 0 && !selectedBankId) {
      setSelectedBankId(banks[0].id);
      loadBankQuestions(banks[0].id);
    }
  }, [banks, selectedBankId, loadBankQuestions]);

  const close = useCallback(() => setIsOpen(false), []);

  const selectBank = useCallback(
    (bankId: string) => {
      setSelectedBankId(bankId);
      loadBankQuestions(bankId);
    },
    [loadBankQuestions],
  );

  const toggleQuestion = useCallback((id: string, checked: boolean) => {
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)));
  }, []);

  const allSelected = selectedIds.length === bankQuestions.length;

  const toggleAll = useCallback(() => {
    setSelectedIds(allSelected ? [] : bankQuestions.map((q) => q.id));
  }, [allSelected, bankQuestions]);

  const importSelected = useCallback(async () => {
    if (!selectedBankId || selectedIds.length === 0) return;
    setImporting(true);
    try {
      await assessmentApi.importBankQuestionsToExam(courseId, examId, selectedBankId, selectedIds);
      await onImported(selectedIds.length);
      setIsOpen(false);
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نستورد الأسئلة من البنك');
    } finally {
      setImporting(false);
    }
  }, [courseId, examId, selectedBankId, selectedIds, onImported, toast]);

  return {
    isOpen,
    open,
    close,
    banks,
    selectedBankId,
    selectBank,
    bankQuestions,
    selectedIds,
    allSelected,
    toggleQuestion,
    toggleAll,
    importing,
    importSelected,
  };
}

export type BankImportState = ReturnType<typeof useBankImport>;
