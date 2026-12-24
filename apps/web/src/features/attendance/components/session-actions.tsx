'use client';

import React, { useState } from 'react';
import { CalendarClock, CheckCheck, Play, RotateCcw, XCircle } from 'lucide-react';
import { Can } from '../../../components/guards/Can';
import { Button } from '../../../components/ui/button';
import { Checkbox } from '../../../components/ui/checkbox';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { DatePicker } from '../../../components/ui/date-picker';
import { Modal } from '../../../components/ui/modal';
import { OverlayPortal } from '../../../components/ui/overlay-portal';
import { Select } from '../../../components/ui/select';
import { Textarea } from '../../../components/ui/textarea';
import { useToast } from '../../../components/ui/toast';
import { attendanceApi } from '../../../lib/attendance-api';
import { formatNumber } from '../../../lib/format';
import type { ClassSession } from '../../../types';
import { toAcademyInput } from '../labels';

export interface SessionActionsProps {
  session: { id: string; title: string; status: ClassSession['status']; starts_at?: string | null; ends_at?: string | null };
  /** Students with no record yet, when the screen knows it. */
  unrecorded?: number;
  onChanged: () => void;
}

type Dialog = 'end' | 'reopen' | 'move' | null;

const REOPEN_FOR = [
  { value: '30', label: 'نص ساعة' },
  { value: '60', label: 'ساعة' },
  { value: '180', label: '٣ ساعات' },
  { value: '1440', label: 'يوم كامل' },
];

/** Start, finish, move, cancel and reopen: each button shows only where the session's state and the permission allow it. */
export function SessionActions({ session, unrecorded, onChanged }: SessionActionsProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [markAbsent, setMarkAbsent] = useState(true);
  const [reason, setReason] = useState('');
  const [minutes, setMinutes] = useState('60');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');

  const [now] = useState(() => Date.now());
  // A session nobody started can still be finished once its time has come.
  const canEnd = session.status === 'in_progress' || (session.status === 'scheduled' && !!session.starts_at && new Date(session.starts_at).getTime() <= now);
  const open = session.status === 'scheduled' || session.status === 'in_progress';

  const run = async (action: () => Promise<unknown>, done: string, failed: string) => {
    setBusy(true);
    try {
      await action();
      setDialog(null);
      toast.success(done);
      onChanged();
    } catch (err) {
      toast.fromError(err, failed);
    } finally {
      setBusy(false);
    }
  };

  const openMove = () => {
    setStartsAt(toAcademyInput(session.starts_at));
    setEndsAt(toAcademyInput(session.ends_at));
    setDialog('move');
  };

  const openReopen = () => {
    setReason('');
    setDialog('reopen');
  };

  const cancel = async () => {
    const ok = await confirm({
      title: 'إلغاء الحصة',
      description: `متأكد تبي تلغي «${session.title}»؟ ما ينرصد فيها حضور بعد الإلغاء.`,
      confirmText: 'ألغِ الحصة',
    });
    if (ok) await run(() => attendanceApi.cancelSession(session.id), 'انلغت الحصة', 'ما قدرنا نلغي الحصة');
  };

  return (
    <>
      {session.status === 'scheduled' && (
        <Can permission="sessions.update">
          <Button size="sm" variant="secondary" isLoading={busy && !dialog} icon={<Play size={14} aria-hidden />} onClick={() => void run(() => attendanceApi.startSession(session.id), 'بدأت الحصة', 'ما قدرنا نبدأ الحصة')}>
            ابدأ الحصة
          </Button>
          <Button size="sm" variant="ghost" icon={<CalendarClock size={14} aria-hidden />} onClick={openMove}>
            انقل الموعد
          </Button>
        </Can>
      )}
      {canEnd && (
        <Can permission="sessions.update">
          <Button size="sm" variant="secondary" icon={<CheckCheck size={14} aria-hidden />} onClick={() => setDialog('end')}>
            أنهِ الحصة
          </Button>
        </Can>
      )}
      {open && (
        <Can permission="sessions.update">
          <Button size="sm" variant="ghost" icon={<XCircle size={14} aria-hidden />} onClick={() => void cancel()}>
            إلغاء
          </Button>
        </Can>
      )}
      {!open && (
        <Can permission="sessions.reopen">
          <Button size="sm" variant="ghost" icon={<RotateCcw size={14} aria-hidden />} onClick={openReopen}>
            أعد فتح الحصة
          </Button>
        </Can>
      )}

      <OverlayPortal>
        <Modal
          isOpen={dialog === 'end'}
          onClose={() => setDialog(null)}
          title="أنهِ الحصة"
          subtitle={session.title}
          size="sm"
          footer={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>رجوع</Button>
              <Button isLoading={busy} onClick={() => void run(() => attendanceApi.endSession(session.id, markAbsent), 'انتهت الحصة', 'ما قدرنا ننهي الحصة')}>أنهِ الحصة</Button>
            </>
          }
        >
          {unrecorded !== undefined && (
            <p className="text-sm text-fg-muted">
              {unrecorded > 0 ? `باقي ${formatNumber(unrecorded)} طالب ما انسجّل حضورهم.` : 'كل طلاب الشعبة انسجّل حضورهم.'}
            </p>
          )}
          <Checkbox
            checked={markAbsent}
            onChange={(e) => setMarkAbsent(e.target.checked)}
            label="سجّل اللي ما انرصد غايب"
            helperText="يوصل تنبيه الغياب للطالب وولي أمره."
          />
        </Modal>

        <Modal
          isOpen={dialog === 'reopen'}
          onClose={() => setDialog(null)}
          title="أعد فتح الحصة"
          subtitle={session.title}
          size="sm"
          footer={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>رجوع</Button>
              <Button
                isLoading={busy}
                disabled={reason.trim().length < 3}
                onClick={() => void run(() => attendanceApi.reopenSession(session.id, reason.trim(), Number(minutes)), 'انفتحت الحصة من جديد', 'ما قدرنا نفتح الحصة')}
              >
                أعد الفتح
              </Button>
            </>
          }
        >
          <Textarea id={`reopen-${session.id}`} label="السبب" required rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} helperText="ينحفظ في سجل العمليات." />
          <Select label="تبقى مفتوحة" options={REOPEN_FOR} value={minutes} onValueChange={setMinutes} />
        </Modal>

        <Modal
          isOpen={dialog === 'move'}
          onClose={() => setDialog(null)}
          title="انقل موعد الحصة"
          subtitle={session.title}
          size="sm"
          footer={
            <>
              <Button variant="ghost" onClick={() => setDialog(null)}>رجوع</Button>
              <Button
                isLoading={busy}
                disabled={!startsAt || (endsAt !== '' && endsAt <= startsAt)}
                onClick={() => void run(() => attendanceApi.rescheduleSession(session.id, { starts_at: startsAt, ends_at: endsAt || undefined }), 'انتقل الموعد وبلّغنا الطلاب', 'ما قدرنا ننقل الموعد')}
              >
                انقل وبلّغ الطلاب
              </Button>
            </>
          }
        >
          <DatePicker withTime label="البداية الجديدة" required value={startsAt} onValueChange={(value) => { setStartsAt(value); setEndsAt(''); }} />
          <DatePicker withTime label="النهاية الجديدة" value={endsAt} onValueChange={setEndsAt} helperText="اتركها فاضية وتبقى مدة الحصة نفسها." error={endsAt !== '' && endsAt <= startsAt ? 'النهاية لازم تكون بعد البداية.' : undefined} />
        </Modal>
      </OverlayPortal>
    </>
  );
}
