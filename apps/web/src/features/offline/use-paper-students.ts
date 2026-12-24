'use client';

import { useEffect, useState } from 'react';
import { attendanceApi, type AttendanceStatus } from '../../lib/attendance-api';
import { ApiError } from '../../lib/api-client';

export interface PaperStudent {
  id: string;
  name: string;
  code: string;
  /** Attendance in the chosen session, when there is one. */
  attendance: AttendanceStatus | null;
}

async function load(classId: string, sessionId?: string): Promise<PaperStudent[]> {
  if (sessionId) {
    try {
      const { roster } = await attendanceApi.getSessionReport(sessionId);
      return roster.map((r) => ({ id: r.student_id, name: r.name ?? 'طالب', code: r.student_code, attendance: r.status }));
    } catch (err) {
      // Someone who marks homework but may not see attendance still needs the names.
      if (!(err instanceof ApiError) || err.status !== 403) throw err;
    }
  }
  const { students = [] } = await attendanceApi.getClass(classId);
  return students.map((s) => ({ id: s.id, name: s.user?.name ?? 'طالب', code: s.student_code, attendance: null }));
}

/** The students whose paper work is marked: the session's roster (with make-up students), or the class. */
export function usePaperStudents(classId: string, sessionId?: string) {
  const [state, setState] = useState<{ key: string; students: PaperStudent[] | null; failed: boolean }>({ key: '', students: null, failed: false });
  const [attempt, setAttempt] = useState(0);
  const key = `${classId}|${sessionId ?? ''}|${attempt}`;

  useEffect(() => {
    let stale = false;
    load(classId, sessionId)
      .then((students) => !stale && setState({ key, students, failed: false }))
      .catch(() => !stale && setState({ key, students: null, failed: true }));
    return () => {
      stale = true;
    };
  }, [classId, sessionId, key]);

  const current = state.key === key;
  return { students: current ? state.students : null, failed: current && state.failed, retry: () => setAttempt((n) => n + 1) };
}
