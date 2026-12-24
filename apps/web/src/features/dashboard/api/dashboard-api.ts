import { apiClient } from '../../../lib/api-client';

/**
 * PERF-07: GET /dashboard/summary — counts, sums and short lists computed on the server.
 * A section is present only when the caller may see it (module + permission + scope); an absent section means
 * "not available to this account", never zero.
 */

export interface StudentsSummary {
  total: number;
  active: number;
}

export interface CoursesSummary {
  total: number;
  published: number;
}

export interface PaymentsSummary {
  pending_count: number;
  pending_amount: number;
  approved_count: number;
  approved_amount: number;
}

export interface PackageSummaryItem {
  id: string;
  name: string;
  price: number | null;
  currency: string | null;
  billing_cycle: string | null;
  duration_months?: number | null;
  duration_days?: number | null;
  status: string;
}

export interface PackagesSummary {
  active_count: number;
  items: PackageSummaryItem[];
}

export interface SessionsSummary {
  total: number;
}

export interface UpcomingSessionItem {
  id: string;
  title: string | null;
  class_name: string | null;
  classroom_name: string | null;
  starts_at: string | null;
  status: 'scheduled' | 'in_progress';
}

export interface UpcomingSessionsSummary {
  items: UpcomingSessionItem[];
}

export interface GradingSummary {
  pending_count: number;
  pending_submissions: number;
  pending_attempts: number;
}

export interface UpcomingMeetingItem {
  id: string;
  title: string;
  course_title: string | null;
  starts_at: string | null;
  duration_minutes: number | null;
  status: string;
}

export interface UpcomingMeetingsSummary {
  items: UpcomingMeetingItem[];
}

export interface RegistrationsSummary {
  pending_count: number;
}

export interface DashboardSections {
  students?: StudentsSummary;
  courses?: CoursesSummary;
  payments?: PaymentsSummary;
  packages?: PackagesSummary;
  sessions?: SessionsSummary;
  upcoming_sessions?: UpcomingSessionsSummary;
  grading?: GradingSummary;
  upcoming_meetings?: UpcomingMeetingsSummary;
  registrations?: RegistrationsSummary;
}

export type DashboardSectionKey = keyof DashboardSections;

export const dashboardApi = {
  async getSummary(sections: readonly DashboardSectionKey[]): Promise<DashboardSections> {
    const res = await apiClient.get<{ sections: DashboardSections }>('/dashboard/summary', {
      params: { sections: sections.join(',') },
    });
    return res.data.sections;
  },
};
