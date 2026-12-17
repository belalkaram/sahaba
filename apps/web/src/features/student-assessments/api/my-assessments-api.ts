import { apiClient } from '../../../lib/api-client';
import type { MyAssessmentPage, MyAssessmentQuery, MyAssignment, MyExam } from '../types';

/**
 * PERF-10: one request for the student's assignments / exams across their active enrollments
 * (instead of one per course). Isolation is enforced by the backend.
 */
async function fetchPage<T>(endpoint: string, query: MyAssessmentQuery): Promise<MyAssessmentPage<T>> {
  const res = await apiClient.get<T[]>(endpoint, {
    params: {
      course_id: query.courseId,
      upcoming: query.upcoming ? 1 : undefined,
      page: query.page,
      per_page: query.perPage,
    },
  });
  const items = res.data ?? [];

  return { items, total: res.meta.pagination?.total ?? items.length };
}

export const myAssessmentsApi = {
  getMyAssignments(query: MyAssessmentQuery = {}): Promise<MyAssessmentPage<MyAssignment>> {
    return fetchPage<MyAssignment>('/me/assignments', query);
  },

  getMyExams(query: MyAssessmentQuery = {}): Promise<MyAssessmentPage<MyExam>> {
    return fetchPage<MyExam>('/me/exams', query);
  },
};
