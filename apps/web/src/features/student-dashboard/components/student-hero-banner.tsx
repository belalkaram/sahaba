'use client';

import { useTenantKind } from '../../../hooks/useTenantKind';
import React, { useEffect, useState } from 'react';
import { PageLink } from '../../../components/guards/PageLink';
import { VideoIcon, BookOpenIcon } from '../../../components/icons';
import { integrationApi } from '../../../lib/integration-api';
import type { Meeting } from '../../../types';

/** Minutes before the start time the join button appears (the backend allows the same window). */
const EARLY_JOIN_MINUTES = 15;

/** The meeting running now, if any: started (or about to) and not yet over. Not cancelled or completed. */
export function liveMeeting(meetings: Meeting[], now = Date.now()): Meeting | null {
  for (const m of meetings) {
    if (m.status === 'cancelled' || m.status === 'completed') continue;
    if (m.status === 'in_progress') return m;
    if (!m.start_time) continue;
    const start = new Date(m.start_time).getTime();
    if (Number.isNaN(start)) continue;
    const end = start + (m.duration_minutes || 60) * 60_000;
    if (now >= start - EARLY_JOIN_MINUTES * 60_000 && now <= end) return m;
  }
  return null;
}

export interface StudentHeroBannerProps {
  name: string;
  studentCode: string;
  meetings: Meeting[];
}

export const StudentHeroBanner: React.FC<StudentHeroBannerProps> = ({
  name,
  studentCode,
  meetings,
}) => {
  // ADR-012: a creator's subscriber follows content and live broadcasts, not classes and attendance.
  const creator = useTenantKind().isCreator;
  // Re-check every 30s so the button appears when the lecture starts and disappears when it ends.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  const live = liveMeeting(meetings, now);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Students never receive join_url in the list; the link is issued by the join endpoint after
  // the backend access and time-window checks.
  const join = async () => {
    if (!live || joining) return;
    setJoining(true);
    setJoinError(null);
    // Open the tab synchronously (inside the click) so pop-up blockers allow it, then point it at the link.
    const tab = window.open('', '_blank');
    try {
      const url = await integrationApi.getMeetingJoinUrl(live.id);
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.location.href = url;
      }
    } catch {
      tab?.close();
      setJoinError(creator ? 'ما قدرنا نفتح البث الحين. جرّب بعد شوي.' : 'ما قدرنا نفتح الحصة الحين. جرّب بعد شوي.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="glass relative overflow-hidden rounded-2xl flex min-h-[290px] flex-col">
      <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8 p-7 sm:px-[52px] sm:py-12 flex-1">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center text-sm font-semibold text-accent">
              {creator ? 'مشترك نشط' : 'طالب نشط'}
            </span>
            {!creator && <span className="text-xs text-fg-muted font-mono">{studentCode}</span>}
          </div>
          <h1 className="mt-3 font-display text-3xl sm:text-5xl leading-tight text-fg-strong">
            يا هلا، {name}  
 </h1>
          <p className="mt-3 text-sm sm:text-base text-fg-muted max-w-xl leading-relaxed">
            {creator ? 'كمّل مشاهدة محتواك، وتابع البث المباشر.' : 'كمّل دروسك، تابع حصصك المباشرة، وخلّ درجاتك فوق.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {live && (
            <button
              type="button"
              onClick={join}
              disabled={joining}
              aria-busy={joining || undefined}
              title={live.title}
              className="btn-primary flex h-[var(--control-h-lg)] items-center justify-center gap-2 rounded-full px-7 font-bold text-sm transition-[filter,opacity] hover:brightness-105 disabled:opacity-60"
            >
              <span className="h-2 w-2 rounded-full bg-[var(--live-dot)] shadow-[0_0_8px_var(--live-dot)]" aria-hidden />
              <VideoIcon size={16} />
              {joining ? (creator ? 'نفتح البث…' : 'نفتح الحصة…') : creator ? 'ادخل البث المباشر' : 'ادخل الحصة المباشرة'}
            </button>
          )}
          <PageLink page="student.courses" href="/student/courses" className="flex h-[var(--control-h-lg)] items-center justify-center gap-2 rounded-full border border-[var(--glass-border)] bg-[var(--glass-bg-strong)] px-7 font-semibold text-sm text-fg shadow-[var(--glass-highlight)] hover:bg-surface-raised transition-colors">
              <BookOpenIcon size={16} />
              {creator ? 'شوف محتواي' : 'شوف موادي'}
            </PageLink>
          {joinError && (
            <p role="alert" className="w-full text-sm text-danger">
              {joinError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

