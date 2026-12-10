'use client';

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { assessmentApi } from '@/lib/assessment-api';
import type { Exam, ExamQuestion } from '@/types';
import { applyMediaChanges, hasMediaChanges, type MediaChanges } from '../../question-media-fields';
import { useToast } from '@/components/ui/toast';
import { useConfirm } from '@/components/ui/confirm-dialog';
import { moveQuestion as swapQuestions, toReorderItems } from '../lib/exam-questions';
import { toQuestionPayload, type QuestionDraft } from '../lib/question-draft';

interface Options {
  courseId: string;
  examId: string;
  questions: ExamQuestion[];
  setQuestions: Dispatch<SetStateAction<ExamQuestion[]>>;
  setExam: Dispatch<SetStateAction<Exam | null>>;
  reload: () => Promise<void>;
}

/**
 * Add / edit / delete / reorder for exam questions. The callbacks read the
 * current list through a ref, so they stay stable while the list changes
 * (memoized question rows keep their props).
 */
export function useQuestionActions({ courseId, examId, questions, setQuestions, setExam, reload }: Options) {
  const toast = useToast();
  const confirm = useConfirm();
  const questionsRef = useRef(questions);
  useEffect(() => {
    questionsRef.current = questions;
  }, [questions]);

  /** The exam's total_points changes with its questions, so it is re-read after each change. */
  const refreshExam = useCallback(async () => {
    const res = await assessmentApi.getExam(courseId, examId);
    setExam(res.exam);
  }, [courseId, examId, setExam]);

  /** Saves the editor's draft; resolves `true` when the editor may close. */
  const saveQuestion = useCallback(
    async (editing: ExamQuestion | null, draft: QuestionDraft, media: MediaChanges): Promise<boolean> => {
      const listBeforeSave = questionsRef.current;
      try {
        let savedId = '';
        if (editing) {
          const updated = await assessmentApi.updateExamQuestion(courseId, examId, editing.id, toQuestionPayload(draft, 'update'));
          savedId = updated.id;
          setQuestions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        } else {
          const created = await assessmentApi.addExamQuestion(courseId, examId, toQuestionPayload(draft, 'create'));
          savedId = created.id;
          setQuestions((prev) => [...prev, created]);
        }

        // Images need the saved question's id, so they are uploaded after it.
        if (savedId && hasMediaChanges(media)) {
          try {
            await applyMediaChanges(courseId, 'exams', examId, savedId, media);
          } catch {
            toast.warning(
              'انحفظ السؤال بس الصورة ما ارتفعت',
              'افتح السؤال وجرّب مرة ثانية (JPG/PNG/WebP لين ٣ ميجابايت).',
            );
          }
          setQuestions(await assessmentApi.getExamQuestions(courseId, examId, true).catch(() => listBeforeSave));
        }

        await refreshExam();
        toast.success(editing ? 'تم تحديث السؤال' : 'تمت إضافة السؤال');
        return true;
      } catch (err) {
        toast.fromError(err, 'ما قدرنا نحفظ السؤال');
        return false;
      }
    },
    [courseId, examId, setQuestions, refreshExam, toast],
  );

  const deleteQuestion = useCallback(
    async (questionId: string) => {
      const ok = await confirm({
        title: 'حذف السؤال',
        description: 'متأكد تبي تحذف السؤال؟',
        confirmText: 'حذف',
      });
      if (!ok) return;
      try {
        await assessmentApi.deleteExamQuestion(courseId, examId, questionId);
        setQuestions((prev) => prev.filter((item) => item.id !== questionId));
        await refreshExam();
        toast.success('تم حذف السؤال');
      } catch (err) {
        toast.fromError(err, 'ما قدرنا نحذف السؤال');
      }
    },
    [courseId, examId, setQuestions, refreshExam, confirm, toast],
  );

  const moveQuestion = useCallback(
    async (index: number, direction: 'up' | 'down') => {
      const reordered = swapQuestions(questionsRef.current, index, direction);
      if (!reordered) return;
      setQuestions(reordered);
      try {
        await assessmentApi.reorderExamQuestions(courseId, examId, toReorderItems(reordered));
      } catch {
        // Revert to the server order.
        reload();
      }
    },
    [courseId, examId, setQuestions, reload],
  );

  return { saveQuestion, deleteQuestion, moveQuestion };
}
