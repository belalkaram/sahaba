'use client';

import React from 'react';
import Link from 'next/link';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { CalendarIcon, QrCodeIcon } from '../../../components/icons';
import type { ScheduleItem } from '../../dashboard/lib/summary-view';

/** PERF-07: built from the summary's `upcoming_sessions` (see features/dashboard/lib/summary-view). */
export type SessionScheduleItem = ScheduleItem;

export interface TodaySessionsCardProps {
  /** null = the account may not see sessions (no sessions.view or the offline module is off). */
  sessions: SessionScheduleItem[] | null;
}

export const TodaySessionsCard: React.FC<TodaySessionsCardProps> = ({ sessions }) => {
  return (
    <Card className="p-5 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-border">
        <div className="flex items-center gap-2">
          <CalendarIcon size={18} className="text-primary" />
          <h3 className="text-sm font-bold text-fg">الحصص الجاية</h3>
        </div>
        <Link href="/teacher/attendance" className="text-xs text-primary hover:underline font-semibold">
          شوف الجدول
        </Link>
      </div>

      {sessions === null ? (
        <div className="text-center py-8 text-xs text-fg-muted">
          غير متاح لحسابك.
        </div>
      ) : sessions.length === 0 ? (
        <div className="text-center py-8 text-xs text-fg-muted">
          ما فيه حصص جاية من اليوم.
        </div>
      ) : (
        <div className="space-y-3">
          {sessions.map((sess) => (
            <div
              key={sess.id}
              className="flex items-center justify-between p-3.5 rounded-md border border-border bg-surface-sunken hover:bg-surface-raised transition-colors"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-xs text-fg">{sess.className}</span>
                  <Badge variant={sess.status === 'in_progress' ? 'success' : 'neutral'}>
                    {sess.status === 'in_progress' ? 'شغّالة الحين' : 'مجدولة'}
                  </Badge>
                </div>
                <div className="text-xs text-fg-muted">
                  {[sess.detail, sess.time].filter(Boolean).join(' • ')}
                </div>
              </div>

              <Link
                href={`/staff/attendance/scan/${sess.id}`}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-primary text-primary-fg text-xs font-semibold hover:bg-primary-hover transition-colors shrink-0"
              >
                <QrCodeIcon size={14} />
                <span>حضّر</span>
              </Link>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

