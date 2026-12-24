'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Button } from '../../components/ui/button';
import { apiMessage } from '../../lib/api-message';
import { cn } from '../../lib/cn';
import { lessonQuestionsApi, type StudentLessonQuestion } from './lesson-questions-api';

interface QuestionCardProps {
  question: StudentLessonQuestion;
  onAnswered: (question: StudentLessonQuestion) => void;
  /** Over the video: what to do after the answer, and «later» for an optional question. */
  onContinue?: () => void;
  onLater?: () => void;
  hint?: string;
}

/** One question of a lesson. The first answer counts; the right one is shown after it. */
export function QuestionCard({ question, onAnswered, onContinue, onLater, hint }: QuestionCardProps) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const answer = question.answer;

  const send = async () => {
    if (chosen === null) return;
    setBusy(true);
    setError(null);
    try {
      onAnswered(await lessonQuestionsApi.answer(question.id, chosen));
    } catch (err) {
      setError(apiMessage(err, 'ما قدرنا نحفظ إجابتك. جرّب مرة ثانية.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 text-start">
      {hint && <p className="text-sm text-fg-muted">{hint}</p>}
      <fieldset className="space-y-3" disabled={busy || Boolean(answer)}>
        <legend className="mb-3 whitespace-pre-wrap text-base font-bold text-fg">
          {question.prompt}
          {question.is_required && !answer && <span className="ms-2 text-xs font-semibold text-warning">لازم تجاوب</span>}
        </legend>
        {question.options.map((option, i) => {
          const right = answer?.correct_option === i;
          const wrong = answer?.chosen_option === i && !answer.is_correct;
          return (
            <label
              key={i}
              className={cn(
                'flex min-h-11 items-center gap-3 rounded-md border px-3 py-2 text-sm text-fg transition-colors',
                right ? 'border-success bg-success-subtle' : wrong ? 'border-danger bg-danger-subtle' : chosen === i ? 'border-primary bg-primary-subtle' : 'border-border bg-surface',
                !answer && 'cursor-pointer hover:bg-surface-muted',
              )}
            >
              <input
                type="radio"
                name={`question-${question.id}`}
                className="h-4 w-4 shrink-0 accent-primary"
                checked={(answer?.chosen_option ?? chosen) === i}
                onChange={() => setChosen(i)}
              />
              <span className="min-w-0 flex-1 break-words">{option}</span>
              {right && <CheckCircle2 size={18} className="shrink-0 text-success" aria-label="الإجابة الصحيحة" />}
              {wrong && <XCircle size={18} className="shrink-0 text-danger" aria-label="إجابتك" />}
            </label>
          );
        })}
      </fieldset>

      {answer && (
        <div role="status" className="space-y-1 text-sm">
          <p className={cn('font-bold', answer.is_correct ? 'text-success' : 'text-danger')}>{answer.is_correct ? 'إجابتك صحيحة' : 'إجابتك مو صحيحة'}</p>
          {answer.explanation && <p className="whitespace-pre-wrap text-fg-muted">{answer.explanation}</p>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      <div className="flex flex-wrap justify-end gap-2">
        {!answer && !question.is_required && onLater && (
          <Button variant="ghost" size="sm" onClick={onLater} disabled={busy}>
            بعدين
          </Button>
        )}
        {!answer && (
          <Button variant="primary" size="sm" onClick={() => void send()} disabled={chosen === null || busy} isLoading={busy}>
            جاوب
          </Button>
        )}
        {answer && onContinue && (
          <Button variant="primary" size="sm" onClick={onContinue}>
            كمّل الدرس
          </Button>
        )}
      </div>
    </div>
  );
}
