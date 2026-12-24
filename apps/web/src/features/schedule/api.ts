import { apiClient } from '../../lib/api-client';
import type { ClassSession } from '../../types';

export interface ClassScheduleItem {
  id: string;
  class_id: string;
  classroom_id: string | null;
  day_of_week: number; // 0 = Sunday .. 6 = Saturday
  start_time: string;
  end_time: string;
  effective_from: string;
  effective_until: string | null;
  title: string | null;
  attendance_mode: 'manual' | 'qr' | 'both' | string;
  is_active: boolean;
  school_class?: { id: string; name: string; course?: { id: string; title: string } | null; teacher?: { user?: { name: string } } };
  classroom?: { id: string; name: string; capacity?: number; branch?: { id: string; name: string } };
}

export interface ScheduleWarning {
  type: string;
  message: string;
  session_id?: string;
  class_name?: string;
}

export interface WeeklyScheduleResponse {
  week_start: string;
  week_end: string;
  sessions: ClassSession[];
  warnings: ScheduleWarning[];
}

export const scheduleApi = {
  async listSchedules(params?: { class_id?: string; classroom_id?: string; day_of_week?: number; course_id?: string; teacher_staff_id?: string }): Promise<ClassScheduleItem[]> {
    return (await apiClient.get<{ schedules: ClassScheduleItem[] }>('/schedules', { params })).data.schedules ?? [];
  },

  async weekly(params?: { week_start?: string; course_id?: string }): Promise<WeeklyScheduleResponse> {
    return (await apiClient.get<WeeklyScheduleResponse>('/schedule/weekly', { params })).data;
  },

  async createSchedule(
    classId: string,
    payload: {
      classroom_id?: string;
      day_of_week: number;
      start_time: string;
      end_time: string;
      effective_from: string;
      effective_until?: string;
      title?: string;
      attendance_mode?: 'manual' | 'qr' | 'both';
      generate_weeks?: number;
    },
  ): Promise<{ schedule: ClassScheduleItem; generated_count: number; warnings: ScheduleWarning[] }> {
    return (
      await apiClient.post<{ schedule: ClassScheduleItem; generated_count: number; warnings: ScheduleWarning[] }>(
        `/classes/${classId}/schedules`,
        payload,
      )
    ).data;
  },

  /** Moves the weekly slot and its coming sessions that nobody touched; sessions moved by hand stay. */
  async updateSchedule(
    id: string,
    payload: { day_of_week?: number; start_time?: string; end_time?: string; classroom_id?: string | null },
  ): Promise<{ schedule: ClassScheduleItem; moved_count: number; kept_count: number }> {
    return (await apiClient.put<{ schedule: ClassScheduleItem; moved_count: number; kept_count: number }>(`/schedules/${id}`, payload)).data;
  },

  async deleteSchedule(id: string): Promise<void> {
    await apiClient.delete(`/schedules/${id}`);
  },

  async generateSessions(
    scheduleId: string,
    payload?: { from?: string; until?: string },
  ): Promise<{ created_count: number; skipped_existing: number; skipped_conflicts: unknown[]; warnings: ScheduleWarning[] }> {
    return (
      await apiClient.post<{
        created_count: number;
        skipped_existing: number;
        skipped_conflicts: unknown[];
        warnings: ScheduleWarning[];
      }>(`/schedules/${scheduleId}/generate`, payload ?? {})
    ).data;
  },
};
