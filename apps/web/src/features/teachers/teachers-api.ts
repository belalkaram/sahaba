import { apiClient } from '../../lib/api-client';

/** ORG-5: one teacher of the academy with subjects, sections and students (GET /teachers, management only). */
export interface TeacherOverview {
  id: string;
  user_id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  status: 'active' | 'inactive' | string;
  courses_count: number;
  classes_count: number;
  students_count: number;
  sessions_this_week: number;
  pending_grading: number;
  courses: { id: string; title: string; status: string }[];
}

export async function listTeachers(): Promise<TeacherOverview[]> {
  return (await apiClient.get<{ teachers: TeacherOverview[] }>('/teachers')).data.teachers;
}
