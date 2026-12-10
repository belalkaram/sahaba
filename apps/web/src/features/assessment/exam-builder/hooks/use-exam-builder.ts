'use client';

import { useCallback, useEffect, useState } from 'react';
import { assessmentApi } from '@/lib/assessment-api';
import { educationApi } from '@/lib/education-api';
import { partial } from '@/lib/partial-failure';
import type { Course, Exam, ExamQuestion, QuestionBank } from '@/types';
import { apiMessage } from '../lib/api-message';
import { DEFAULT_SETTINGS_DRAFT, settingsDraftFromExam, toExamSettingsPayload, type ExamSettingsDraft } from '../lib/exam-settings';
import { useQuestionActions } from './use-question-actions';

export type BuilderFeedback = { type: 'success' | 'error'; text: string } | null;

/**
 * Data and mutations of the exam builder: the exam, its questions, the course
 * banks, the settings draft and the publish / close lifecycle. Every callback
 * is stable for a given course/exam, so memoized children skip re-renders.
 */
export function useExamBuilder(courseId: string, examId: string) {
  const [course, setCourse] = useState<Course | null>(null);
  const [exam, setExam] = useState<Exam | null>(null);
  const [questions, setQuestions] = useState<ExamQuestion[]>([]);
  const [questionBanks, setQuestionBanks] = useState<QuestionBank[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [feedback, setFeedback] = useState<BuilderFeedback>(null);
  const [settings, setSettings] = useState<ExamSettingsDraft>(DEFAULT_SETTINGS_DRAFT);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [c, examData, qList, banks] = await Promise.all([
        educationApi.getCourse(courseId).catch(partial(null)),
        assessmentApi.getExam(courseId, examId),
        assessmentApi.getExamQuestions(courseId, examId, true).catch(partial([])),
        assessmentApi.getQuestionBanks(courseId).catch(partial([])),
      ]);
      setCourse(c);
      setExam(examData.exam);
      setQuestions(qList);
      setQuestionBanks(banks);
      setSettings(settingsDraftFromExam(examData.exam));
    } catch (err) {
      setFeedback({ type: 'error', text: apiMessage(err, 'ما قدرنا نحمّل الاختبار.') });
    } finally {
      setLoading(false);
    }
  }, [courseId, examId]);

  useEffect(() => {
    // Initial fetch; the state updates happen after the awaited requests.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData();
  }, [loadData]);

  const updateSettings = useCallback((patch: Partial<ExamSettingsDraft>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const saveSettings = useCallback(
    async (draft: ExamSettingsDraft) => {
      setSavingSettings(true);
      setFeedback(null);
      try {
        const updated = await assessmentApi.updateExam(courseId, examId, toExamSettingsPayload(draft));
        setExam(updated);
        setFeedback({ type: 'success', text: 'انحفظت إعدادات الاختبار.' });
        setTimeout(() => setFeedback(null), 3000);
      } catch (err) {
        setFeedback({ type: 'error', text: apiMessage(err, 'ما قدرنا نحفظ الإعدادات.') });
      } finally {
        setSavingSettings(false);
      }
    },
    [courseId, examId],
  );

  const publishExam = useCallback(async () => {
    setFeedback(null);
    try {
      setExam(await assessmentApi.publishExam(courseId, examId));
      setFeedback({ type: 'success', text: 'انتشر الاختبار! الطلاب يقدرون يحلّونه الحين.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: apiMessage(err, 'ما ينفع ننشر الاختبار. لازم يكون فيه سؤال واحد على الأقل، ومجموع الدرجات أكبر من صفر.'),
      });
    }
  }, [courseId, examId]);

  const closeExam = useCallback(async () => {
    try {
      setExam(await assessmentApi.closeExam(courseId, examId));
      setFeedback({ type: 'success', text: 'انقفل الاختبار، وما فيه محاولات جديدة.' });
    } catch (err) {
      setFeedback({ type: 'error', text: apiMessage(err, 'ما قدرنا نقفل الاختبار.') });
    }
  }, [courseId, examId]);

  const questionActions = useQuestionActions({ courseId, examId, questions, setQuestions, setExam, reload: loadData });

  return {
    course,
    exam,
    questions,
    questionBanks,
    loading,
    feedback,
    setFeedback,
    settings,
    savingSettings,
    updateSettings,
    saveSettings,
    publishExam,
    closeExam,
    reload: loadData,
    ...questionActions,
  };
}
