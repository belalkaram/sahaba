/**
 * Attendance & Offline Learning API Client (Phase R5)
 * Adheres strictly to Master Spec and AGENTS.md.
 */

import { apiClient } from './api-client';
import type {
  AttendanceRecord,
  AttendanceScanResult,
  ClassSession,
  SchoolClass,
  StudentAttendanceSummary,
  StudentQrTokenData,
} from '../types';

export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';
export type StudyMode = 'online' | 'offline' | 'both';

export interface ScanAttendancePayload {
  token?: string;
  qr_data?: string;
  makeup?: boolean;
  makeup_for_session_id?: string;
}

export interface RecordManualAttendancePayload {
  student_id: string;
  status: AttendanceStatus;
  notes?: string;
  makeup?: boolean;
  makeup_for_session_id?: string;
}

export interface CorrectAttendancePayload {
  status: 'present' | 'absent' | 'late' | 'excused';
  reason: string;
}

export interface CreateClassPayload {
  name: string;
  code?: string | null;
  branch_id?: string | null;
  teacher_staff_id?: string;
  course_id?: string | null;
  capacity?: number | null;
  status?: 'active' | 'archived';
}

export interface CreateSessionPayload {
  title?: string;
  classroom_id?: string;
  starts_at?: string;
  ends_at?: string;
  attendance_mode?: 'manual' | 'qr' | 'both';
  timing_mode?: 'scheduled' | 'open';
  grace_period_minutes?: number;
  status?: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
}

/** Whether attendance can be recorded now, and the reason when it cannot. */
export interface AttendanceWindow {
  open: boolean;
  code: string | null;
  message: string | null;
  opens_at: string | null;
  closes_at: string | null;
}

export interface SessionInfo {
  id: string;
  title: string;
  starts_at?: string | null;
  ends_at?: string | null;
  status: ClassSession['status'];
  attendance_mode: 'manual' | 'qr' | 'both';
  timing_mode?: string;
  classroom?: { id: string; name: string } | null;
  class?: { id: string; name: string; status?: string; course?: { id: string; title: string } | null; teacher_name?: string | null } | null;
  window: AttendanceWindow;
}

export interface SessionSummary {
  total_enrolled: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  /** Present + late. */
  attended: number;
  makeup: number;
  unrecorded: number;
  attendance_rate_percentage: number;
}

export interface RosterRow {
  student_id: string;
  name: string | null;
  student_code: string;
  mode: StudyMode | null;
  record_id: string | null;
  status: AttendanceStatus | null;
  recorded_at: string | null;
  is_makeup: boolean;
}

export interface SessionReportData {
  session: SessionInfo;
  summary: SessionSummary;
  records: AttendanceRecord[];
  roster: RosterRow[];
  unrecorded: RosterRow[];
}

export type TodaySession = SessionInfo & { summary: SessionSummary; unrecorded: RosterRow[] };

export const attendanceApi = {
  // --- Student QR & Card (R5-1, R5-5) ---
  async getStudentQr(): Promise<StudentQrTokenData> {
    const res = await apiClient.get<StudentQrTokenData>('/me/attendance-qr');
    return res.data;
  },

  async getMyAttendance(): Promise<StudentAttendanceSummary> {
    const res = await apiClient.get<StudentAttendanceSummary>('/me/attendance');
    return res.data;
  },

  // --- Attendance Scanning & Recording (R5-2, R5-4) ---
  async scanAttendance(sessionId: string, payload: ScanAttendancePayload): Promise<AttendanceScanResult> {
    const res = await apiClient.post<AttendanceScanResult>(`/sessions/${sessionId}/attendance/scan`, payload);
    return res.data;
  },

  async scanQr(sessionId: string, qrData: string): Promise<AttendanceScanResult> {
    return this.scanAttendance(sessionId, qrData.includes('.') ? { token: qrData } : { qr_data: qrData });
  },

  async recordManual(sessionId: string, payload: RecordManualAttendancePayload): Promise<{ record: AttendanceRecord; already_recorded: boolean }> {
    const res = await apiClient.post<{ record: AttendanceRecord; already_recorded: boolean }>(`/sessions/${sessionId}/attendance`, payload);
    return res.data;
  },

  /** Marks everyone still without a record (or only the given students). Existing records are never touched. */
  async recordRemaining(sessionId: string, status: AttendanceStatus, studentIds?: string[]): Promise<{ created: number; skipped: number }> {
    const res = await apiClient.post<{ created: number; skipped: number }>(`/sessions/${sessionId}/attendance/bulk`, { status, student_ids: studentIds });
    return res.data;
  },

  /** The day's sessions in the user's scope (Riyadh day; today when no date is given). */
  async getOfflineDay(date?: string): Promise<{ date: string; sessions: TodaySession[] }> {
    const res = await apiClient.get<{ date: string; sessions: TodaySession[] }>('/offline/today', { params: { date } });
    return res.data;
  },

  async correctAttendance(recordId: string, payload: CorrectAttendancePayload): Promise<{ message: string; record: AttendanceRecord }> {
    const res = await apiClient.put<{ message: string; record: AttendanceRecord }>(`/attendance-records/${recordId}`, payload);
    return res.data;
  },

  async deleteAttendanceRecord(recordId: string, reason?: string): Promise<{ message: string }> {
    const res = await apiClient.delete<{ message: string }>(`/attendance-records/${recordId}`, {
      body: { reason },
    });
    return res.data;
  },

  async getSessionReport(sessionId: string): Promise<SessionReportData> {
    const res = await apiClient.get<SessionReportData>(`/sessions/${sessionId}/attendance/report`);
    return res.data;
  },

  // --- Sessions (R5-4, R5-7) ---
  async getSessions(
    classIdOrParams?: string | { status?: string; from?: string; to?: string; class_id?: string; course_id?: string; teacher_staff_id?: string },
  ): Promise<ClassSession[]> {
    if (typeof classIdOrParams === 'string') {
      const res = await apiClient.get<{ sessions: ClassSession[] }>(`/classes/${classIdOrParams}/sessions`);
      return res.data.sessions ?? [];
    }
    const res = await apiClient.get<{ sessions: ClassSession[] }>('/sessions', { params: classIdOrParams });
    return res.data.sessions ?? [];
  },

  /** REV-4 / J-11: sessions of every class the signed-in user belongs to (one request, server-scoped). */
  async getMySessions(params?: { from?: string; to?: string }): Promise<ClassSession[]> {
    const res = await apiClient.get<ClassSession[]>('/me/sessions', { params });
    return res.data ?? [];
  },

  async getSession(id: string): Promise<ClassSession> {
    const res = await apiClient.get<{ session: ClassSession }>(`/sessions/${id}`);
    return res.data.session;
  },

  async startSession(id: string): Promise<ClassSession> {
    const res = await apiClient.post<{ session: ClassSession }>(`/sessions/${id}/start`);
    return res.data.session;
  },

  async endSession(id: string, markAbsentRemaining = false): Promise<ClassSession> {
    const res = await apiClient.post<{ session: ClassSession }>(`/sessions/${id}/end`, {
      mark_absent_remaining: markAbsentRemaining,
    });
    return res.data.session;
  },

  async cancelSession(id: string): Promise<ClassSession> {
    const res = await apiClient.post<{ session: ClassSession }>(`/sessions/${id}/cancel`);
    return res.data.session;
  },

  async reopenSession(id: string, reason: string, minutes?: number): Promise<ClassSession> {
    const res = await apiClient.post<{ session: ClassSession }>(`/sessions/${id}/reopen`, { reason, minutes });
    return res.data.session;
  },

  /** Times without a zone are read as Riyadh time. */
  async rescheduleSession(id: string, payload: { starts_at: string; ends_at?: string; classroom_id?: string | null }): Promise<ClassSession> {
    const res = await apiClient.put<{ session: ClassSession }>(`/sessions/${id}/schedule`, payload);
    return res.data.session;
  },

  async createSession(classId: string, payload: CreateSessionPayload): Promise<ClassSession> {
    const res = await apiClient.post<{ session: ClassSession }>(`/classes/${classId}/sessions`, payload);
    return res.data.session;
  },

  // --- Classes (R5-7) ---
  async getClasses(params?: { branch_id?: string; course_id?: string; teacher_staff_id?: string; status?: string }): Promise<SchoolClass[]> {
    const res = await apiClient.get<{ classes: SchoolClass[] }>('/classes', { params });
    return res.data.classes ?? [];
  },

  async getClass(id: string): Promise<SchoolClass> {
    const res = await apiClient.get<{ class: SchoolClass }>(`/classes/${id}`);
    return res.data.class;
  },

  async createClass(payload: CreateClassPayload): Promise<SchoolClass> {
    const res = await apiClient.post<{ class: SchoolClass }>('/classes', payload);
    return res.data.class;
  },

  async updateClass(id: string, payload: Partial<CreateClassPayload>): Promise<SchoolClass> {
    const res = await apiClient.put<{ class: SchoolClass }>(`/classes/${id}`, payload);
    return res.data.class;
  },

  /** A class with sessions is archived instead of deleted. */
  async deleteClass(id: string): Promise<{ archived: boolean; message: string }> {
    const res = await apiClient.delete<{ archived: boolean; message: string }>(`/classes/${id}`);
    return res.data;
  },

  async enrollStudent(
    classId: string,
    studentId: string,
    options?: { mode?: StudyMode; override_capacity?: boolean; reason?: string },
  ): Promise<void> {
    await apiClient.post(`/classes/${classId}/students`, { student_id: studentId, ...options });
  },

  async setStudentMode(classId: string, studentId: string, mode: StudyMode): Promise<void> {
    await apiClient.put(`/classes/${classId}/students/${studentId}`, { mode });
  },

  async setEnrollmentMode(enrollmentId: string, mode: StudyMode): Promise<void> {
    await apiClient.put(`/enrollments/${enrollmentId}/mode`, { mode });
  },

  async removeStudent(classId: string, studentId: string): Promise<void> {
    await apiClient.delete(`/classes/${classId}/students/${studentId}`);
  },
};
