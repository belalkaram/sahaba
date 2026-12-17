import type { Assignment, Exam } from '../../types';

/** Course reference carried by every /me assessment item. */
export interface MyCourseRef {
  id: string;
  title: string;
  code?: string | null;
}

/** The caller's own latest submission. score/feedback stay null until the teacher publishes the grade. */
export interface MySubmission {
  id: string;
  assignment_id: string;
  attempt_number?: number;
  submitted_at?: string | null;
  is_late?: boolean;
  status: 'submitted' | 'graded';
  is_grade_published: boolean;
  score: number | string | null;
  feedback: string | null;
}

/** GET /me/assignments item. */
export interface MyAssignment extends Omit<Assignment, 'my_submission' | 'course'> {
  course: MyCourseRef;
  my_status: 'pending' | 'submitted' | 'graded';
  my_submission: MySubmission | null;
}

/** The caller's own latest attempt. score stays null until released. */
export interface MyAttempt {
  id: string;
  attempt_number: number;
  status: string;
  started_at?: string | null;
  submitted_at?: string | null;
  score: number | string | null;
}

/** GET /me/exams item. */
export interface MyExam extends Omit<Exam, 'course' | 'student_attempts' | 'questions' | 'can_attempt'> {
  course: MyCourseRef;
  my_status: 'not_started' | 'in_progress' | 'submitted' | 'graded';
  my_attempts_count: number;
  can_attempt: boolean;
  my_attempt: MyAttempt | null;
}

export interface MyAssessmentQuery {
  courseId?: string;
  upcoming?: boolean;
  page?: number;
  perPage?: number;
}

export interface MyAssessmentPage<T> {
  items: T[];
  total: number;
}

/** Server bound (StudentAssessmentFeed::MAX_PER_PAGE): pages ask for one full page. */
export const MY_ASSESSMENTS_PAGE_SIZE = 100;
