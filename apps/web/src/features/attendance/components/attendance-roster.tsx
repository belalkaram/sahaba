'use client';

import React, { useMemo, useState } from 'react';
import { Info, Users } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { EmptyState } from '../../../components/ui/empty-state';
import { Modal } from '../../../components/ui/modal';
import { OverlayPortal } from '../../../components/ui/overlay-portal';
import { Select } from '../../../components/ui/select';
import { Tabs } from '../../../components/ui/tabs';
import { Textarea } from '../../../components/ui/textarea';
import { useToast } from '../../../components/ui/toast';
import { useCan } from '../../../hooks/useCan';
import { ApiError } from '../../../lib/api-client';
import { attendanceApi, type AttendanceStatus, type AttendanceWindow, type RosterRow } from '../../../lib/attendance-api';
import { formatNumber, formatTime } from '../../../lib/format';
import { ATTENDANCE_STATUS, ATTENDANCE_STATUSES } from '../labels';

export interface AttendanceRosterProps {
  sessionId: string;
  roster: RosterRow[];
  window: AttendanceWindow;
  onChanged: () => void;
  /** Which list opens first. */
  initial?: 'all' | 'unrecorded';
}

const expected = (row: RosterRow) => row.status === null && row.mode !== 'online';

/**
 * The class roster with everyone's current status. A missing student is recorded with one tap; an existing record is
 * only changed through a correction with a reason, so nothing is ever replaced silently.
 */
export function AttendanceRoster({ sessionId, roster, window: recording, onChanged, initial = 'all' }: AttendanceRosterProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const canRecord = useCan('attendance.record') && recording.open;
  const canCorrect = useCan('attendance.correct');
  const [list, setList] = useState<string>(initial);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [marking, setMarking] = useState<AttendanceStatus | null>(null);
  const [correcting, setCorrecting] = useState<{ recordId: string; name: string; from: AttendanceStatus } | null>(null);
  const [status, setStatus] = useState<AttendanceStatus>('present');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const missing = useMemo(() => roster.filter(expected), [roster]);
  const shown = list === 'unrecorded' ? missing : list === 'recorded' ? roster.filter((r) => r.status) : roster;

  const openCorrection = (recordId: string, name: string, from: AttendanceStatus, to: AttendanceStatus = from) => {
    setStatus(to);
    setReason('');
    setCorrecting({ recordId, name, from });
  };

  const record = async (row: RosterRow, next: AttendanceStatus) => {
    setSavingId(row.student_id);
    try {
      await attendanceApi.recordManual(sessionId, { student_id: row.student_id, status: next });
      onChanged();
    } catch (err) {
      // Someone else recorded the student meanwhile: show what is there and offer the correction.
      const existing = err instanceof ApiError && err.code === 'ATTENDANCE_EXISTS' ? (err.details?.record as { id: string; status: AttendanceStatus } | undefined) : undefined;
      if (existing && canCorrect) openCorrection(existing.id, row.name ?? row.student_code, existing.status, next);
      else toast.fromError(err, 'ما قدرنا نسجّل الحضور');
      if (existing) onChanged();
    } finally {
      setSavingId(null);
    }
  };

  const markRest = async (next: AttendanceStatus) => {
    const ok = await confirm({
      title: `سجّل الباقي «${ATTENDANCE_STATUS[next].label}»`,
      description:
        next === 'absent'
          ? `بنسجّل ${formatNumber(missing.length)} طالب غايبين، ويوصل تنبيه الغياب. متأكد؟`
          : `بنسجّل ${formatNumber(missing.length)} طالب. اللي مسجّل من قبل ما يتغيّر.`,
      confirmText: 'سجّل الباقي',
    });
    if (!ok) return;
    setMarking(next);
    try {
      const { created } = await attendanceApi.recordRemaining(sessionId, next, missing.map((r) => r.student_id));
      toast.success(`انسجّل ${formatNumber(created)} طالب`);
      onChanged();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نسجّل الباقي');
    } finally {
      setMarking(null);
    }
  };

  const correct = async () => {
    if (!correcting) return;
    setSaving(true);
    try {
      await attendanceApi.correctAttendance(correcting.recordId, { status, reason: reason.trim() });
      setCorrecting(null);
      toast.success('انحفظ التصحيح');
      onChanged();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نصحّح الحضور');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {!recording.open && recording.message && (
        <p role="status" className="flex items-start gap-2 rounded-md bg-surface-muted p-3 text-sm text-fg-muted">
          <Info size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>{recording.message}{canCorrect ? ' تقدر تصحّح المسجّل بسبب.' : ''}</span>
        </p>
      )}

      <Tabs
        fullWidth
        tabs={[
          { id: 'all', label: 'الكل', badge: formatNumber(roster.length) },
          { id: 'unrecorded', label: 'ما انسجّل', badge: formatNumber(missing.length) },
          { id: 'recorded', label: 'مسجّل', badge: formatNumber(roster.filter((r) => r.status).length) },
        ]}
        activeTab={list}
        onChange={setList}
      />

      {canRecord && missing.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-fg-muted">سجّل الباقي ({formatNumber(missing.length)}):</span>
          <Button size="sm" variant="subtle" isLoading={marking === 'present'} disabled={marking !== null} onClick={() => void markRest('present')}>حاضرين</Button>
          <Button size="sm" variant="danger" isLoading={marking === 'absent'} disabled={marking !== null} onClick={() => void markRest('absent')}>غايبين</Button>
        </div>
      )}

      {shown.length === 0 ? (
        <EmptyState
          compact
          icon={<Users size={24} aria-hidden />}
          title={roster.length === 0 ? 'ما فيه طلاب في الشعبة' : list === 'unrecorded' ? 'الكل انسجّل' : 'للحين ما انسجّل أحد'}
          description={roster.length === 0 ? 'ضيف الطلاب للشعبة عشان ترصد حضورهم.' : list === 'unrecorded' ? 'ما بقى طالب بدون حالة.' : 'سجّل الحضور يدوي أو بالماسح.'}
        />
      ) : (
        <ul className="divide-y divide-border-subtle rounded-md border border-border">
          {shown.map((row) => (
            <li key={row.student_id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-fg">{row.name ?? 'طالب'}</p>
                <p className="flex flex-wrap items-center gap-2 text-xs text-fg-muted">
                  <span className="ltr-isolate font-mono">{row.student_code}</span>
                  {row.mode === 'online' && <span>يدرس أونلاين</span>}
                  {row.is_makeup && <Badge size="sm" variant="accent">تعويض</Badge>}
                  {row.recorded_at && <span>{formatTime(row.recorded_at)}</span>}
                </p>
              </div>
              {row.status && row.record_id ? (
                <div className="flex shrink-0 items-center gap-2">
                  <Badge variant={ATTENDANCE_STATUS[row.status].variant}>{ATTENDANCE_STATUS[row.status].label}</Badge>
                  {canCorrect && (
                    <Button size="sm" variant="ghost" aria-label={`صحّح حضور ${row.name ?? row.student_code}`} onClick={() => openCorrection(row.record_id!, row.name ?? row.student_code, row.status!)}>
                      صحّح
                    </Button>
                  )}
                </div>
              ) : canRecord ? (
                <div role="group" aria-label={`حضور ${row.name ?? row.student_code}`} className="grid shrink-0 grid-cols-4 gap-1.5 sm:flex">
                  {ATTENDANCE_STATUSES.map((s) => (
                    <Button key={s} size="sm" className="px-2 sm:px-3" variant={s === 'present' ? 'subtle' : s === 'absent' ? 'danger' : 'secondary'} disabled={savingId === row.student_id} onClick={() => void record(row, s)}>
                      {ATTENDANCE_STATUS[s].label}
                    </Button>
                  ))}
                </div>
              ) : (
                <Badge variant="neutral">ما انسجّل</Badge>
              )}
            </li>
          ))}
        </ul>
      )}

      <OverlayPortal>
        <Modal
          isOpen={correcting !== null}
          onClose={() => setCorrecting(null)}
          title="صحّح الحضور"
          subtitle={correcting ? `${correcting.name} · مسجّل الحين: ${ATTENDANCE_STATUS[correcting.from].label}` : undefined}
          size="sm"
          footer={
            <>
              <Button variant="ghost" onClick={() => setCorrecting(null)}>رجوع</Button>
              <Button isLoading={saving} disabled={reason.trim().length < 3 || status === correcting?.from} onClick={() => void correct()}>احفظ التصحيح</Button>
            </>
          }
        >
          <Select label="الحالة الصحيحة" options={ATTENDANCE_STATUSES.map((s) => ({ value: s, label: ATTENDANCE_STATUS[s].label }))} value={status} onValueChange={(v) => setStatus(v as AttendanceStatus)} />
          <Textarea id="correction-reason" label="سبب التصحيح" required rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} helperText="ينحفظ في سجل تغييرات الحضور." />
        </Modal>
      </OverlayPortal>
    </div>
  );
}
