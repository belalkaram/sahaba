import { apiClient } from '../../lib/api-client';

/** ORG-5: a question the teacher puts at a moment of a lesson. */
export interface LessonQuestionInput {
  at_seconds: number;
  prompt: string;
  options: string[];
  correct_option: number;
  explanation?: string | null;
  is_required: boolean;
}

export interface StaffLessonQuestion extends LessonQuestionInput {
  id: string;
  answers_count: number;
  correct_answers_count: number;
}

export interface LessonQuestionResult {
  student_id: string;
  name: string | null;
  student_code: string | null;
  answered: number;
  correct: number;
  total: number;
  last_answer_at: string | null;
}

/** What a student gets: the right answer comes only inside `answer`. */
export interface StudentLessonQuestion {
  id: string;
  at_seconds: number;
  prompt: string;
  options: string[];
  is_required: boolean;
  answer: { chosen_option: number; is_correct: boolean; correct_option: number; explanation: string | null } | null;
}

export const lessonQuestionsApi = {
  async forStaff(lessonId: string): Promise<StaffLessonQuestion[]> {
    return (await apiClient.get<{ questions: StaffLessonQuestion[] }>(`/lessons/${lessonId}/questions`)).data.questions;
  },
  async forStudent(lessonId: string): Promise<StudentLessonQuestion[]> {
    return (await apiClient.get<{ questions: StudentLessonQuestion[] }>(`/lessons/${lessonId}/questions`)).data.questions;
  },
  async create(lessonId: string, data: LessonQuestionInput): Promise<void> {
    await apiClient.post(`/lessons/${lessonId}/questions`, data);
  },
  async update(id: string, data: Partial<LessonQuestionInput>): Promise<void> {
    await apiClient.put(`/lesson-questions/${id}`, data);
  },
  async remove(id: string): Promise<void> {
    await apiClient.delete(`/lesson-questions/${id}`);
  },
  async results(lessonId: string): Promise<LessonQuestionResult[]> {
    return (await apiClient.get<{ results: LessonQuestionResult[] }>(`/lessons/${lessonId}/question-results`)).data.results;
  },
  async answer(id: string, option: number): Promise<StudentLessonQuestion> {
    return (await apiClient.post<{ question: StudentLessonQuestion }>(`/lesson-questions/${id}/answer`, { option })).data.question;
  },
};
