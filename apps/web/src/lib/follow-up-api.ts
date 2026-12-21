/** OD-52 — the assistant's follow-up data: marks, students whose parents need a call, money due. */
import { apiClient } from './api-client';
import type { Page } from '../hooks/use-paged-list';

export interface FollowUpSummary {
  students: number;
  sessions_today: number;
  present_today: number;
  absent_today: number;
  needs_contact: number;
  overdue: number;
  due_soon: number;
  can_review_payments: boolean;
  pending_payments: number;
}

export interface FollowUpPerson {
  student_id: string;
  student_name: string | null;
  student_code: string;
  student_phone: string | null;
  parents: { name: string | null; phone: string | null; relation: string | null }[];
}

export type GradeType = 'exam' | 'assignment' | 'paper';

export interface FollowUpGrade {
  id: string;
  student_id: string;
  student_name: string | null;
  student_code: string | null;
  type: GradeType;
  title: string | null;
  score: number;
  max_score: number;
  percentage: number;
  is_published: boolean;
  graded_at: string;
}

export interface ContactStudent extends FollowUpPerson {
  average: number | null;
  grades_count: number;
  attendance_rate: number | null;
  absences: number;
  reasons: ('low_score' | 'low_attendance')[];
}

export interface DueItem extends FollowUpPerson {
  id: string;
  kind: 'subscription' | 'instalment';
  package: string | null;
  amount: number;
  currency: string;
  due_at: string;
  status: 'overdue' | 'due_soon';
  payment_under_review: boolean;
}

export const followUpApi = {
  async summary(): Promise<FollowUpSummary> {
    return (await apiClient.get<FollowUpSummary>('/follow-up/summary')).data;
  },
  async grades(filters: { search?: string; type?: string }, page: number): Promise<Page<FollowUpGrade>> {
    const params: Record<string, string | number> = { page };
    if (filters.search) params.search = filters.search;
    if (filters.type) params.type = filters.type;
    const res = await apiClient.get<FollowUpGrade[]>('/follow-up/grades', { params });
    return { items: res.data, total: res.meta.pagination?.total ?? res.data.length, lastPage: res.meta.pagination?.last_page ?? 1 };
  },
  async needsContact(): Promise<{ thresholds: { score_below: number; attendance_below: number }; students: ContactStudent[] }> {
    return (await apiClient.get<{ thresholds: { score_below: number; attendance_below: number }; students: ContactStudent[] }>('/follow-up/needs-contact')).data;
  },
  async dues(): Promise<{ due_soon_days: number; overdue_window_days: number; dues: DueItem[] }> {
    return (await apiClient.get<{ due_soon_days: number; overdue_window_days: number; dues: DueItem[] }>('/follow-up/dues')).data;
  },
};
