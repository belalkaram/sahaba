'use client';

import React from 'react';
import { ErrorState } from '../../../components/ui/error-state';
import { Modal } from '../../../components/ui/modal';
import { Skeleton } from '../../../components/ui/skeleton';
import { useSessionReport } from '../use-session-report';
import { AttendanceRoster } from './attendance-roster';
import { AttendanceSummary } from './attendance-summary';

/** The roster of one session over the current page. */
export function SessionAttendanceModal({ sessionId, onClose, onChanged }: { sessionId: string | null; onClose: () => void; onChanged: () => void }) {
  const { report, error, reload } = useSessionReport(sessionId);

  return (
    <Modal isOpen={sessionId !== null} onClose={onClose} title="كشف الحضور" subtitle={report ? `${report.session.title} · ${report.session.class?.name ?? ''}` : undefined} size="lg">
      {report ? (
        <>
          <AttendanceSummary summary={report.summary} />
          <AttendanceRoster
            key={report.session.id}
            sessionId={report.session.id}
            roster={report.roster}
            window={report.session.window}
            initial={report.session.window.open ? 'unrecorded' : 'all'}
            onChanged={() => {
              void reload();
              onChanged();
            }}
          />
        </>
      ) : error ? (
        <ErrorState description={error} onRetry={() => void reload()} />
      ) : (
        <Skeleton className="h-64 w-full" />
      )}
    </Modal>
  );
}
