'use client';

import { Can } from '../../../../../components/guards/Can';
import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { attendanceApi } from '../../../../../lib/attendance-api';
import { ApiError } from '../../../../../lib/api-client';
import { SESSION_STATUS } from '../../../../../features/attendance/labels';
import { useSessionReport } from '../../../../../features/attendance/use-session-report';
import { AttendanceRoster } from '../../../../../features/attendance/components/attendance-roster';
import { useQrScanner } from '../../../../../features/attendance/use-qr-scanner';
import { Card } from '../../../../../components/ui/card';
import { Button } from '../../../../../components/ui/button';
import { Badge } from '../../../../../components/ui/badge';
import { Modal } from '../../../../../components/ui/modal';
import { useToast } from '../../../../../components/ui/toast';
import { formatDateTime, formatNumber, formatTime } from '../../../../../lib/format';
import {
  Flashlight,
  RefreshCw,
  ArrowRight,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  XCircle,
  LogOut,
  Camera,
  CameraOff,
} from 'lucide-react';
import { apiMessage, apiErrorCode } from '../../../../../lib/api-message';

/** A student of another class with the same subject: the missed session this attendance can make up for. */
interface MakeupOffer {
  code: string;
  studentName: string;
  className: string | null;
  missed: { id: string; title: string; starts_at: string | null; class_name: string | null }[];
}

interface RecentScanItem {
  id: string;
  recordId?: string;
  name: string;
  code: string;
  status: 'present' | 'late' | 'already';
  time: string;
  isDuplicate: boolean;
}

export default function StaffAttendanceSessionScannerPage() {
  const toast = useToast();
  const params = useParams();
  const sessionId = params?.sessionId as string;

  // One request with the session, its counters and its roster; attendance.scan alone is enough for it.
  const { report, error: sessionError, reload } = useSessionReport(sessionId);
  const session = report?.session ?? null;

  const [makeup, setMakeup] = useState<MakeupOffer | null>(null);
  const [activeTab, setActiveTab] = useState<'recent' | 'unrecorded'>('recent');

  // Scanner UI & feedback state
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastScanResult, setLastScanResult] = useState<{
    type: 'success' | 'already' | 'error';
    title: string;
    message: string;
    studentName?: string;
    studentCode?: string;
    status?: string;
    recordId?: string;
  } | null>(null);

  // Undo state (30-second timer for last scan)
  const [undoSecondsLeft, setUndoSecondsLeft] = useState<number>(0);
  const [undoRecordId, setUndoRecordId] = useState<string | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);

  // Recent scans list
  const [recentScans, setRecentScans] = useState<RecentScanItem[]>([]);

  // End session dialog
  const [isEndModalOpen, setIsEndModalOpen] = useState(false);
  const [isEnding, setIsEnding] = useState(false);

  // Audio feedback via Web Audio API
  const playAudioFeedback = useCallback((type: 'success' | 'already' | 'error') => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (type === 'success') {
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1760, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.15);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      } else if (type === 'already') {
        osc.frequency.setValueAtTime(587, ctx.currentTime);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.2);
        osc.start();
        osc.stop(ctx.currentTime + 0.2);
      } else {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(150, ctx.currentTime + 0.25);
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.3);
        osc.start();
        osc.stop(ctx.currentTime + 0.3);
      }
    } catch {
      // AudioContext fallback
    }
  }, []);

  // Haptic feedback
  const triggerHaptic = useCallback((type: 'success' | 'already' | 'error') => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      if (type === 'success') navigator.vibrate(100);
      else if (type === 'already') navigator.vibrate([60, 60, 60]);
      else navigator.vibrate([150, 80, 150]);
    }
  }, []);

  // Countdown timer for undo
  useEffect(() => {
    if (undoSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setUndoSecondsLeft((prev) => {
        if (prev <= 1) {
          setUndoRecordId(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [undoSecondsLeft]);

  // Handle scanned raw QR token or barcode
  const handleProcessScan = useCallback(
    async (decodedText: string, makeupFor?: string) => {
      if (isProcessing || !sessionId) return;
      setIsProcessing(true);

      const isDynamicToken = decodedText.includes('.');
      const payload = {
        ...(isDynamicToken ? { token: decodedText } : { qr_data: decodedText }),
        ...(makeupFor ? { makeup: true, makeup_for_session_id: makeupFor } : {}),
      };

      try {
        const res = await attendanceApi.scanAttendance(sessionId, payload);

        const isDuplicate = res.already_recorded;
        const resultType = isDuplicate ? 'already' : 'success';

        playAudioFeedback(resultType);
        triggerHaptic(resultType);

        const studentStatus = (res.student.status as 'present' | 'late') || 'present';

        setLastScanResult({
          type: resultType,
          title: isDuplicate
            ? 'مسجّل من قبل'
            : studentStatus === 'late'
            ? 'انسجّل حضوره (متأخر)'
            : 'انسجّل حضوره',
          message: res.message,
          studentName: res.student.name,
          studentCode: res.student.student_code,
          status: studentStatus,
          recordId: res.record?.id,
        });

        // Set undo timer for new scans
        if (!isDuplicate && res.record?.id) {
          setUndoRecordId(res.record.id);
          setUndoSecondsLeft(40);
        }

        // Add to recent scans list
        setRecentScans((prev) => [
          {
            id: res.student.id + '-' + Date.now(),
            recordId: res.record?.id,
            name: res.student.name,
            code: res.student.student_code,
            status: isDuplicate ? 'already' : studentStatus,
            time: formatTime(new Date()),
            isDuplicate,
          },
          ...prev.slice(0, 14),
        ]);

        // Refresh report stats
        void reload();
      } catch (err: unknown) {
        playAudioFeedback('error');
        triggerHaptic('error');

        const errCode = apiErrorCode(err);
        let msg = apiMessage(err, '');

        // Standardized Arabic error messages
        if (errCode === 'QR_TOKEN_EXPIRED' || errCode === 'QR_EXPIRED') {
          msg = 'كود الـ QR منتهي، خلّ الطالب يحدّث بطاقته.';
        } else if (errCode === 'STUDENT_NOT_IN_CLASS' || errCode === 'NOT_ENROLLED') {
          const details = err instanceof ApiError ? err.details : undefined;
          msg = `${details?.student_name ?? 'الطالب'} مو من طلاب هذه الشعبة.`;
          if (details?.makeup_allowed) {
            setMakeup({
              code: decodedText,
              studentName: String(details.student_name ?? 'الطالب'),
              className: typeof details.class_name === 'string' ? details.class_name : null,
              missed: (details.missed_sessions as MakeupOffer['missed'] | undefined) ?? [],
            });
          }
        } else if (errCode === 'STUDENT_INACTIVE') {
          msg = 'حساب الطالب مو نشط أو معلّق.';
        } else if (!msg) {
          msg = 'ما قدرنا نتحقق من الكود. جرّب مرة ثانية.';
        }

        setLastScanResult({
          type: 'error',
          title: 'ما قدرنا نسجّل الحضور',
          message: msg,
        });
      } finally {
        setTimeout(() => {
          setIsProcessing(false);
        }, 800);
      }
    },
    [sessionId, isProcessing, playAudioFeedback, triggerHaptic, reload]
  );

  // Setup universal camera scanner
  const {
    videoRef,
    isScanning,
    hasCamera,
    hasTorch,
    isTorchOn,
    error: scannerError,
    engine,
    startScanner,
    stopScanner,
    toggleTorch,
    flipCamera,
  } = useQrScanner({
    onScan: handleProcessScan,
    enabled: session?.window.open ?? false,
  });

  // Undo the last scan while the server still allows it (45 s; the button stops a little earlier)
  const handleUndoLastScan = async () => {
    if (!undoRecordId) return;
    setIsUndoing(true);
    try {
      await attendanceApi.deleteAttendanceRecord(undoRecordId, 'تراجع فوري عن المسح');

      // Remove from recent scans
      setRecentScans((prev) => prev.filter((s) => s.recordId !== undoRecordId));
      setLastScanResult(null);
      setUndoRecordId(null);
      setUndoSecondsLeft(0);

      // Refresh report
      void reload();
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نتراجع عن المسح');
    } finally {
      setIsUndoing(false);
    }
  };

  // End session and mark remaining students as absent
  const handleConfirmEndSession = async () => {
    if (!sessionId) return;
    setIsEnding(true);
    try {
      await attendanceApi.endSession(sessionId, true);
      setIsEndModalOpen(false);
      stopScanner();
      toast.success('انتهت الحصة وانرصد الغياب');
      void reload();
    } catch (err: unknown) {
      toast.fromError(err, 'ما قدرنا نقفل الحصة');
    } finally {
      setIsEnding(false);
    }
  };

  return (
    <div className="space-y-4 max-w-2xl mx-auto text-start pb-12">
      {/* Top Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
        <Link
          href="/staff/attendance/scan"
          className="flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg font-medium transition-colors"
        >
          <ArrowRight size={16} />
          <span>كل حصص اليوم</span>
        </Link>

        {session && (
          <div className="flex items-center gap-2">
            <Badge variant={SESSION_STATUS[session.status].variant}>{SESSION_STATUS[session.status].label}</Badge>
            {session.status === 'in_progress' && <Can permission="sessions.update"><Button
              variant="outline"
              size="sm"
              onClick={() => setIsEndModalOpen(true)}
              className="text-danger border-danger/30 hover:bg-danger/10 gap-1 text-xs"
            >
              <LogOut size={14} />
              <span>اقفل الحصة</span>
            </Button></Can>}
          </div>
        )}
      </div>

      {sessionError && (
        <div className="p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs">
          {sessionError}
        </div>
      )}

      {/* Session Title & KPIs */}
      {session && (
        <div className="space-y-3">
          <div>
            <h1 className="text-lg font-bold text-fg">{session.title}</h1>
            <p className="text-xs text-fg-muted">
              {session.class?.name || 'شعبة غير محددة'}
              {session.classroom?.name ? ` • ${session.classroom.name}` : ''}
            </p>
            {!session.window.open && session.window.message && (
              <p role="status" className="mt-2 rounded-md bg-warning-subtle p-3 text-sm text-warning-subtle-fg">{session.window.message}</p>
            )}
          </div>

          {/* Quick Metrics Bar */}
          {report && (
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="p-2 rounded-lg bg-surface border border-border">
                <div className="text-xs text-fg-muted">المسجلين</div>
                <div className="text-base font-bold text-fg font-mono">
                  {formatNumber(report.summary.total_enrolled)}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-success/10 border border-success/20">
                <div className="text-xs text-success">حاضر</div>
                <div className="text-base font-bold text-success font-mono">
                  {formatNumber(report.summary.present)}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-warning/10 border border-warning/20">
                <div className="text-xs text-warning">متأخر</div>
                <div className="text-base font-bold text-warning font-mono">
                  {formatNumber(report.summary.late)}
                </div>
              </div>
              <div className="p-2 rounded-lg bg-danger/10 border border-danger/20">
                <div className="text-xs text-danger">ما انسجّل</div>
                <div className="text-base font-bold text-danger font-mono">
                  {formatNumber(report.summary.unrecorded)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Camera Viewfinder */}
      <div className="relative rounded-2xl overflow-hidden bg-black aspect-[4/3] max-h-[380px] flex items-center justify-center border border-border shadow-inner">
        <video
          ref={videoRef}
          className="w-full h-full object-cover"
          playsInline
          muted
        />

        {/* Scan Reticle Frame */}
        {isScanning && (
          <div className="absolute inset-0 pointer-events-none flex items-center justify-center p-8">
            <div className="relative w-56 h-56 border-2 border-primary/70 rounded-2xl shadow-[0_0_0_9999px_rgba(0,0,0,0.5)]">
              {/* Animated Scan Line */}
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-primary shadow-[0_0_8px_var(--color-primary)] animate-pulse" />
              <div className="absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 border-primary" />
              <div className="absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 border-primary" />
              <div className="absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 border-primary" />
              <div className="absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 border-primary" />
            </div>
          </div>
        )}

        {/* Camera Control Overlay */}
        <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-auto">
          <Badge variant="neutral" className="bg-black/60 text-white backdrop-blur-md text-xs">
            {engine === 'native' ? 'ماسح سريع' : 'ماسح متوافق (ZXing)'}
          </Badge>

          <div className="flex items-center gap-2">
            {hasTorch && (
              <button
                type="button"
                onClick={toggleTorch}
                className={`p-2 rounded-full backdrop-blur-md text-white transition-all ${
                  isTorchOn ? 'bg-warning text-black' : 'bg-black/60 hover:bg-black/80'
                }`}
                title="شغّل الفلاش"
              >
                <Flashlight size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={flipCamera}
              className="p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-all"
              title="بدّل الكاميرا"
            >
              <RefreshCw size={16} />
            </button>
            <button
              type="button"
              onClick={isScanning ? stopScanner : startScanner}
              className="p-2 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-md transition-all"
              title={isScanning ? 'وقّف الكاميرا' : 'شغّل الكاميرا'}
            >
              {isScanning ? <CameraOff size={16} /> : <Camera size={16} />}
            </button>
          </div>
        </div>

        {/* Scanner Error message */}
        {scannerError && (
          <div className="absolute inset-x-4 bottom-4 p-3 rounded-lg bg-danger/90 text-white text-xs text-center backdrop-blur-md">
            {scannerError}
          </div>
        )}
      </div>

      {/* Floating Scan Result Notification & Undo Card */}
      {lastScanResult && (
        <Card
          className={`p-4 transition-all animate-in fade-in slide-in-from-top-2 border ${
            lastScanResult.type === 'success'
              ? 'border-success/40 bg-success/5'
              : lastScanResult.type === 'already'
              ? 'border-warning/40 bg-warning/5'
              : 'border-danger/40 bg-danger/5'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${
                  lastScanResult.type === 'success'
                    ? 'bg-success/20 text-success'
                    : lastScanResult.type === 'already'
                    ? 'bg-warning/20 text-warning'
                    : 'bg-danger/20 text-danger'
                }`}
              >
                {lastScanResult.type === 'success' ? (
                  <CheckCircle2 size={20} />
                ) : lastScanResult.type === 'already' ? (
                  <AlertCircle size={20} />
                ) : (
                  <XCircle size={20} />
                )}
              </div>

              <div>
                <h4 className="font-bold text-sm text-fg">
                  {lastScanResult.studentName || lastScanResult.title}
                </h4>
                <p className="text-xs text-fg-muted">{lastScanResult.message}</p>
                {lastScanResult.studentCode && (
                  <div className="text-xs font-mono text-fg-muted mt-0.5">
                    كود: {lastScanResult.studentCode}
                  </div>
                )}
              </div>
            </div>

            {/* Undo button with countdown */}
            {undoRecordId && undoSecondsLeft > 0 && (
              <Can permission="attendance.delete"><Button
                variant="outline"
                size="sm"
                onClick={handleUndoLastScan}
                disabled={isUndoing}
                className="gap-1.5 text-xs text-danger hover:bg-danger/10 border-danger/30"
              >
                <RotateCcw size={14} className={isUndoing ? 'animate-spin' : ''} />
                <span>تراجع ({undoSecondsLeft} ث)</span>
              </Button></Can>
            )}
          </div>
        </Card>
      )}

      {/* Tabs: Recent Scans vs Unrecorded */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center gap-2 border-b border-border">
          <button
            type="button"
            onClick={() => setActiveTab('recent')}
            className={`pb-2.5 px-3 text-xs font-bold transition-colors border-b-2 ${
              activeTab === 'recent'
                ? 'border-primary text-fg'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            آخر الحاضرين ({formatNumber(recentScans.length)})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('unrecorded')}
            className={`pb-2.5 px-3 text-xs font-bold transition-colors border-b-2 ${
              activeTab === 'unrecorded'
                ? 'border-primary text-fg'
                : 'border-transparent text-fg-muted hover:text-fg'
            }`}
          >
            ما انسجّل ({formatNumber(report?.summary.unrecorded ?? 0)})
          </button>
        </div>

        {activeTab === 'recent' ? (
          recentScans.length === 0 ? (
            <div className="p-6 text-center text-fg-muted text-xs bg-surface-sunken rounded-xl">
              وجّه الكاميرا على بطاقة الطالب، وحضوره ينسجّل على طول.
            </div>
          ) : (
            <div className="space-y-2">
              {recentScans.map((s) => (
                <div
                  key={s.id}
                  className="p-3 rounded-lg bg-surface border border-border flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-full bg-surface-sunken flex items-center justify-center font-bold text-fg">
                      {s.name.slice(0, 1)}
                    </span>
                    <div>
                      <div className="font-bold text-fg">{s.name}</div>
                      <div className="text-xs text-fg-muted font-mono">{s.code}</div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge
                      variant={
                        s.status === 'present'
                          ? 'success'
                          : s.status === 'late'
                          ? 'warning'
                          : 'neutral'
                      }
                    >
                      {s.status === 'present'
                        ? 'حاضر'
                        : s.status === 'late'
                        ? 'متأخر'
                        : 'مسجّل من قبل'}
                    </Badge>
                    <span className="text-xs font-mono text-fg-muted">{s.time}</span>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          report && (
            <AttendanceRoster
              key={report.session.id}
              sessionId={report.session.id}
              roster={report.roster}
              window={report.session.window}
              initial="unrecorded"
              onChanged={() => void reload()}
            />
          )
        )}
      </div>

      {/* Make-up: same subject, another class */}
      <Modal isOpen={makeup !== null} onClose={() => setMakeup(null)} title="حضور تعويضي" subtitle={makeup?.studentName} size="sm">
        <p className="text-sm text-fg-muted">
          الطالب من {makeup?.className ? `شعبة «${makeup.className}»` : 'شعبة ثانية'} لنفس المادة. اختار الحصة اللي يعوّضها:
        </p>
        <ul className="space-y-2">
          {makeup?.missed.map((m) => (
            <li key={m.id}>
              <Button
                variant="secondary"
                fullWidth
                disabled={isProcessing}
                className="h-auto justify-between gap-3 whitespace-normal py-2 text-start"
                onClick={() => {
                  setMakeup(null);
                  void handleProcessScan(makeup.code, m.id);
                }}
              >
                <span>{m.title}</span>
                <span className="text-xs text-fg-muted">{formatDateTime(m.starts_at)}</span>
              </Button>
            </li>
          ))}
        </ul>
      </Modal>

      {/* End Session Confirmation Modal */}
      <Modal
        isOpen={isEndModalOpen}
        onClose={() => setIsEndModalOpen(false)}
        title="اقفل الحصة وارصد الغياب"
        size="md"
      >
        <div className="space-y-4 text-start">
          <p className="text-sm text-fg-muted">
            متأكد تبي تقفل الحصة الحين؟
          </p>

          <div className="p-3 rounded-lg bg-warning/10 border border-warning/20 text-xs text-warning space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <AlertCircle size={14} />
              <span>الغياب ينرصد لحاله ويوصل لأولياء الأمور:</span>
            </div>
            <div>
              كل طالب ما انمسحت بطاقته بينسجّل <strong>«غائب»</strong> تلقائي،
              ويوصل تنبيه غياب لأولياء أمورهم على طول.
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsEndModalOpen(false)}
              disabled={isEnding}
            >
              إلغاء
            </Button>
            <Button
              variant="danger"
              size="sm"
              onClick={handleConfirmEndSession}
              disabled={isEnding}
              className="gap-1.5"
            >
              {isEnding ? 'نقفلها...' : 'أكّد، اقفل الحصة وارصد الغياب'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
