'use client';

import { use, useCallback, useMemo, useState } from 'react';
import Link from 'next/link';
import type { ExamQuestion } from '@/types';
import { ModelAnswerReleasePanel } from '@/features/assessment/model-answer-release-panel';
import { useExamBuilder } from '@/features/assessment/exam-builder/hooks/use-exam-builder';
import { useBankImport } from '@/features/assessment/exam-builder/hooks/use-bank-import';
import { canPublishExam, totalPoints } from '@/features/assessment/exam-builder/lib/exam-questions';
import { ExamBuilderHeader } from '@/features/assessment/exam-builder/components/exam-builder-header';
import { BuilderFeedbackBanner } from '@/features/assessment/exam-builder/components/builder-feedback-banner';
import { ExamPreview } from '@/features/assessment/exam-builder/components/exam-preview';
import { QuestionsPanel } from '@/features/assessment/exam-builder/components/questions-panel';
import { ExamSettingsForm } from '@/features/assessment/exam-builder/components/exam-settings-form';
import { PublishChecklist } from '@/features/assessment/exam-builder/components/publish-checklist';
import { QuestionEditorModal } from '@/features/assessment/exam-builder/components/question-editor-modal';
import { BankImportModal } from '@/features/assessment/exam-builder/components/bank-import-modal';

interface PageProps {
  params: Promise<{ id: string; examId: string }>;
}

/** Which question the editor modal is open for (`null` = a new one); `undefined` = closed. */
type EditorTarget = ExamQuestion | null | undefined;

export default function ExamBuilderPage({ params }: PageProps) {
  const { id: courseId, examId } = use(params);
  const builder = useExamBuilder(courseId, examId);
  const { exam, questions, settings, setFeedback, reload } = builder;

  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [editorTarget, setEditorTarget] = useState<EditorTarget>(undefined);

  const onImported = useCallback(
    async (count: number) => {
      await reload();
      setFeedback({ type: 'success', text: `استوردنا ${count} سؤال من بنك الأسئلة!` });
    },
    [reload, setFeedback],
  );
  const bank = useBankImport({ courseId, examId, banks: builder.questionBanks, onImported });

  const points = useMemo(() => totalPoints(questions), [questions]);
  const canPublish = canPublishExam(questions.length, points);

  const togglePreview = useCallback(() => setIsPreviewMode((on) => !on), []);
  const exitPreview = useCallback(() => setIsPreviewMode(false), []);
  const openNewQuestion = useCallback(() => setEditorTarget(null), []);
  const openEditQuestion = useCallback((q: ExamQuestion) => setEditorTarget(q), []);
  const closeEditor = useCallback(() => setEditorTarget(undefined), []);

  if (builder.loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!exam) {
    return (
      <div className="p-8 text-center space-y-4">
        <p className="text-secondary">الاختبار هذا مو موجود أو انحذف.</p>
        <Link href={`/teacher/courses/${courseId}`} className="text-primary hover:underline font-bold">
          ارجع للمقرر
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-16">
      <ExamBuilderHeader
        courseId={courseId}
        courseTitle={builder.course?.title}
        exam={exam}
        isPreviewMode={isPreviewMode}
        canPublish={canPublish}
        onTogglePreview={togglePreview}
        onPublish={builder.publishExam}
        onClose={builder.closeExam}
      />

      <BuilderFeedbackBanner feedback={builder.feedback} />

      {isPreviewMode ? (
        <ExamPreview questions={questions} durationMinutes={settings.durationMinutes} onExit={exitPreview} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <QuestionsPanel
            questions={questions}
            totalPoints={points}
            onAddQuestion={openNewQuestion}
            onImportFromBank={bank.open}
            onMove={builder.moveQuestion}
            onEdit={openEditQuestion}
            onDelete={builder.deleteQuestion}
          />

          <div className="space-y-6">
            <ExamSettingsForm draft={settings} saving={builder.savingSettings} onChange={builder.updateSettings} onSubmit={builder.saveSettings} />
            <PublishChecklist questionCount={questions.length} canPublish={canPublish} durationMinutes={settings.durationMinutes} />
            <ModelAnswerReleasePanel courseId={courseId} kind="exams" itemId={examId} />
          </div>
        </div>
      )}

      {editorTarget !== undefined && <QuestionEditorModal question={editorTarget} onCancel={closeEditor} onSave={builder.saveQuestion} />}

      <BankImportModal state={bank} />
    </div>
  );
}
