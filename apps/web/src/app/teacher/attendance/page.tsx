'use client';

/** Attendance of one session: the class roster with everyone's current status, by hand or by scanning. */

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, QrCode, ScanBarcode } from 'lucide-react';
import { Can } from '../../../components/guards/Can';
import { Button, buttonClasses } from '../../../components/ui/button';
import { Card } from '../../../components/ui/card';
import { EmptyState } from '../../../components/ui/empty-state';
import { ErrorState } from '../../../components/ui/error-state';
import { PageHeader } from '../../../components/ui/page-header';
import { Select } from '../../../components/ui/select';
import { Skeleton } from '../../../components/ui/skeleton';
import { useToast } from '../../../components/ui/toast';
import { AttendanceRoster } from '../../../features/attendance/components/attendance-roster';
import { AttendanceSummary } from '../../../features/attendance/components/attendance-summary';
import { LiveQrScannerModal, type CheckedInStudent } from '../../../features/attendance/components/live-qr-scanner-modal';
import { SESSION_STATUS } from '../../../features/attendance/labels';
import { useSessionReport } from '../../../features/attendance/use-session-report';
import { attendanceApi } from '../../../lib/attendance-api';
import { formatDateTime, formatTime } from '../../../lib/format';
import { partial } from '../../../lib/partial-failure';
import type { ClassSession, SchoolClass } from '../../../types';

/** The running session first, then the latest one that has started. */
function defaultSession(sessions: ClassSession[]): string {
  const live = sessions.find((s) => s.status === 'in_progress');
  const started = sessions.find((s) => s.status !== 'cancelled' && s.starts_at && new Date(s.starts_at).getTime() <= Date.now());
  return (live ?? started ?? sessions[sessions.length - 1])?.id ?? '';
}

export default function TeacherAttendancePage() {
  const toast = useToast();
  const [classes, setClasses] = useState<SchoolClass[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [classId, setClassId] = useState('');
  const [sessions, setSessions] = useState<{ classId: string; items: ClassSession[] } | null>(null);
  const [sessionId, setSessionId] = useState('');
  const { report, error, reload } = useSessionReport(sessionId);

  const [readerOpen, setReaderOpen] = useState(false);
  const [code, setCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [attendees, setAttendees] = useState<CheckedInStudent[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    attendanceApi
      .getClasses()
      .then((list) => {
        if (stale) return;
        setClasses(list);
        setFailed(false);
        setClassId((id) => id || (list.find((c) => c.status !== 'archived') ?? list[0])?.id || '');
      })
      .catch(() => !stale && setFailed(true));
    return () => {
      stale = true;
    };
  }, [attempt]);

  useEffect(() => {
    if (!classId) return;
    let stale = false;
    void attendanceApi
      .getSessions(classId)
      .catch(partial([] as ClassSession[]))
      .then((items) => {
        if (stale) return;
        setSessions({ classId, items });
        setSessionId(defaultSession(items));
      });
    return () => {
      stale = true;
    };
  }, [classId]);

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !sessionId) return;
    setScanning(true);
    try {
      const { student, message } = await attendanceApi.scanQr(sessionId, code.trim());
      setAttendees((prev) => [{ name: student.name, code: student.student_code, time: formatTime(new Date()), mode: 'QR' }, ...prev]);
      setNotice(`${student.name}: ${message}`);
      setCode('');
      void reload();
    } catch (err) {
      setNotice(null);
      toast.fromError(err, 'ما قدرنا نسجّل الحضور بهذا الكود');
    } finally {
      setScanning(false);
    }
  };

  const items = sessions?.classId === classId ? sessions.items : null;
  const session = items?.find((s) => s.id === sessionId) ?? null;
  const canScan = report?.session.window.open && report.session.attendance_mode !== 'manual';

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="الحضور"
        description="سجّل الحضور يدوي أو بالكود، وكل غياب ينربط بحصته."
        breadcrumbs={[{ label: 'الرئيسية', href: '/teacher/dashboard' }, { label: 'الحضور' }]}
        actions={
          canScan && (
            <Can permission={['attendance.scan', 'attendance.record']}>
              <Button variant="secondary" icon={<ScanBarcode size={16} aria-hidden />} onClick={() => { setAttendees([]); setNotice(null); setReaderOpen(true); }}>
                قارئ الباركود
              </Button>
              <Link href={`/staff/attendance/scan/${sessionId}`} className={buttonClasses()}>
                <QrCode size={16} aria-hidden /> امسح بالكاميرا
              </Link>
            </Can>
          )
        }
      />

      {failed ? (
        <ErrorState onRetry={() => setAttempt((n) => n + 1)} />
      ) : (
        <Card padding="sm" className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label="الشعبة"
              value={classId}
              onValueChange={(id) => { setSessionId(''); setClassId(id); }}
              options={(classes ?? []).map((c) => ({ value: c.id, label: `${c.name}${c.course ? ` · ${c.course.title}` : ''}${c.status === 'archived' ? ' (مؤرشفة)' : ''}` }))}
            />
            <Select
              label="الحصة"
              value={sessionId}
              onValueChange={setSessionId}
              disabled={!items || items.length === 0}
              placeholder={items?.length === 0 ? 'ما فيه حصص' : 'اختار الحصة'}
              options={(items ?? []).map((s) => ({ value: s.id, label: `${formatDateTime(s.starts_at)} · ${s.title} · ${SESSION_STATUS[s.status].label}` }))}
            />
          </div>

          {report ? (
            <>
              <AttendanceSummary summary={report.summary} />
              <AttendanceRoster key={report.session.id} sessionId={report.session.id} roster={report.roster} window={report.session.window} onChanged={() => void reload()} />
            </>
          ) : error ? (
            <ErrorState description={error} onRetry={() => void reload()} />
          ) : classes && (classes.length === 0 || items?.length === 0) ? (
            <EmptyState
              compact
              icon={<CalendarDays size={24} aria-hidden />}
              title={classes.length === 0 ? 'ما فيه شعب عندك' : 'ما فيه حصص لهذه الشعبة'}
              description="جدول حصة للشعبة عشان ترصد حضورها."
            />
          ) : (
            <Skeleton className="h-64 w-full" />
          )}
        </Card>
      )}

      <LiveQrScannerModal
        session={session}
        isOpen={readerOpen}
        onClose={() => setReaderOpen(false)}
        scannedCode={code}
        onScannedCodeChange={setCode}
        onScanSubmit={submitCode}
        isScanning={scanning}
        liveAttendees={attendees}
        recordSuccess={notice}
      />
    </div>
  );
}
