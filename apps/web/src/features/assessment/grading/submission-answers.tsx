'use client';

import React, { useEffect, useState } from 'react';
import { Badge } from '../../../components/ui/badge';
import { assessmentApi, type SubmissionAnswerItem } from '../../../lib/assessment-api';
import { formatNumber } from '../../../lib/format';
import type { AssignmentSubmission } from '../../../types';

/** The answers to the homework's questions, with what the system already graded. Nothing for a file/text homework. */
export function SubmissionAnswers({ submission }: { submission: AssignmentSubmission }) {
  const [answers, setAnswers] = useState<SubmissionAnswerItem[]>([]);
  const [failed, setFailed] = useState(false);
  const courseId = submission.assignment?.course_id;

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    assessmentApi
      .getSubmissionAnswers(courseId, submission.assignment_id, submission.id)
      .then((list) => !cancelled && setAnswers(list))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [courseId, submission.assignment_id, submission.id]);

  if (failed) return <p role="alert" className="text-sm text-danger">ما قدرنا نحمّل إجابات الأسئلة. اقفل النافذة وافتحها مرة ثانية قبل ما ترصد الدرجة.</p>;

  return (
    <ol className="space-y-2">
      {answers.map((a, i) => {
        const manual = a.awarded_points === null;
        return (
          <li key={a.id} className="space-y-1.5 rounded-md border border-border bg-background p-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-fg">السؤال {formatNumber(i + 1)}</span>
              <Badge size="sm" variant={manual ? 'warning' : Number(a.awarded_points) > 0 ? 'success' : 'danger'}>
                {manual ? `يبي تقييمك (من ${formatNumber(Number(a.question?.points), 1)})` : `${formatNumber(Number(a.awarded_points), 1)} من ${formatNumber(Number(a.question?.points), 1)}`}
              </Badge>
            </div>
            <p className="text-fg">{a.question?.question_text}</p>
            <p className="whitespace-pre-wrap text-fg-muted">{a.answer_text || a.selected_options?.join('، ') || 'ما جاوب.'}</p>
          </li>
        );
      })}
    </ol>
  );
}
