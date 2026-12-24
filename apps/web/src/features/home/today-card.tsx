'use client';

import { CalendarDays, QrCode, Video } from 'lucide-react';
import { PageLink } from '../../components/guards/PageLink';
import { Badge } from '../../components/ui/badge';
import { buttonClasses } from '../../components/ui/button-styles';
import { Card } from '../../components/ui/card';
import { formatDateTime, formatTime } from '../../lib/format';
import type { DashboardSections } from '../dashboard/api/dashboard-api';
import { toAgenda, type AgendaItem } from '../dashboard/lib/summary-view';

/** Today's sessions and live classes. Not shown to an account that may see neither. */
export function TodayCard({ sections }: { sections: DashboardSections }) {
  const agenda = toAgenda(sections.upcoming_sessions?.items, sections.upcoming_meetings?.items);
  if (!agenda) return null;

  return (
    <Card padding="sm" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-bold text-fg">
          <CalendarDays size={18} className="text-primary" aria-hidden /> يومك
        </h2>
        <div className="flex gap-4 text-sm font-semibold text-primary">
          <PageLink page="staff.offline" href="/staff/offline" className="hover:underline">حصص اليوم</PageLink>
          <PageLink page="staff.meetings" href="/teacher/meetings" className="hover:underline">الحصص المباشرة</PageLink>
        </div>
      </div>

      {agenda.today.length > 0 ? (
        <ul className="space-y-2">{agenda.today.map((item) => <AgendaRow key={`${item.kind}-${item.id}`} item={item} />)}</ul>
      ) : (
        <div className="rounded-md border border-dashed border-border p-4 text-sm text-fg-muted">
          <p>ما عندك حصص باقية اليوم.</p>
          {agenda.next && (
            <p className="mt-1">الجاية: <b className="text-fg">{agenda.next.title}</b>، {formatDateTime(agenda.next.startsAt)}</p>
          )}
        </div>
      )}
    </Card>
  );
}

function AgendaRow({ item }: { item: AgendaItem }) {
  const live = item.kind === 'live';
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-surface-sunken p-3">
      <div className="min-w-0 space-y-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-fg">
          {item.title}
          <Badge variant={live ? 'info' : 'neutral'}>{live ? 'مباشرة' : 'أوفلاين'}</Badge>
          {item.running && <Badge variant="success">شغّالة الحين</Badge>}
        </p>
        <p className="text-xs text-fg-muted">{[formatTime(item.startsAt), item.detail].filter(Boolean).join(' • ')}</p>
      </div>
      {live ? (
        <PageLink page="staff.meetings" href="/teacher/meetings" className={buttonClasses('secondary', 'sm')}>
          <Video size={14} aria-hidden /> افتح
        </PageLink>
      ) : (
        <PageLink page="staff.attendance.scan.session" href={`/staff/attendance/scan/${item.id}`} className={buttonClasses('primary', 'sm')}>
          <QrCode size={14} aria-hidden /> حضّر
        </PageLink>
      )}
    </li>
  );
}
