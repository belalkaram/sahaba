'use client';

import { Can } from '../../components/guards/Can';
import React from 'react';
import { ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Card, CardHeader } from '../../components/ui/card';
import { EmptyState } from '../../components/ui/empty-state';
import type { Branch, Classroom } from '../../lib/admin-api';
import { formatNumber } from '../../lib/format';
import { OWNERSHIP_LABELS, roomTypeLabel } from './labels';

export interface BranchDetailsProps {
  branch: Branch;
  onEdit: () => void;
  onDelete: () => void;
  onAddRoom: () => void;
  onEditRoom: (room: Classroom) => void;
  onDeleteRoom: (room: Classroom) => void;
}

/** Everything known about one branch, its numbers, and its rooms. */
export function BranchDetails({ branch, onEdit, onDelete, onAddRoom, onEditRoom, onDeleteRoom }: BranchDetailsProps) {
  const facts: [string, React.ReactNode][] = [
    ['نوع المكان', OWNERSHIP_LABELS[branch.ownership] ?? '—'],
    ...(branch.ownership !== 'owned' ? ([['المركز أو المالك', branch.host_name]] as [string, React.ReactNode][]) : []),
    ['المسؤول', branch.manager_name],
    ['الجوال', branch.contact_phone && <a href={`tel:${branch.contact_phone}`} className="ltr-isolate text-primary hover:underline">{branch.contact_phone}</a>],
    ['الإيميل', branch.email && <a href={`mailto:${branch.email}`} className="ltr-isolate break-all text-primary hover:underline">{branch.email}</a>],
    ['أوقات العمل', branch.working_hours],
    ['المدينة', branch.city],
    ['العنوان', branch.address],
    [
      'الموقع',
      // Only web links: the API accepts any URL scheme.
      branch.map_url && /^https?:\/\//i.test(branch.map_url) && (
        <a href={branch.map_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
          افتح الخريطة <ExternalLink size={14} aria-hidden />
        </a>
      ),
    ],
  ];

  return (
    <div className="space-y-4">
      <Card className="space-y-4">
        <CardHeader
          title={
            <span className="flex flex-wrap items-center gap-2">
              {branch.name}
              {branch.code && <span className="ltr-isolate text-sm text-fg-muted">{branch.code}</span>}
              <Badge size="sm" variant={branch.status === 'active' ? 'success' : 'danger'}>{branch.status === 'active' ? 'شغّال' : 'موقوف'}</Badge>
            </span>
          }
          actions={
            <div className="flex gap-2">
              <Can permission="branches.update"><Button size="sm" variant="secondary" icon={<Pencil size={14} aria-hidden />} onClick={onEdit}>تعديل</Button></Can>
              <Can permission="branches.delete"><Button size="sm" variant="danger" icon={<Trash2 size={14} aria-hidden />} onClick={onDelete}>حذف</Button></Can>
            </div>
          }
        />
        <dl className="grid grid-cols-3 gap-3 text-center">
          {(
            [
              ['القاعات', branch.classrooms_count],
              ['إجمالي المقاعد', Number(branch.total_capacity ?? 0)],
              ['الشُّعب', branch.classes_count],
            ] as const
          ).map(([label, value]) => (
            <div key={label} className="rounded-md bg-surface-muted p-3">
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="mt-1 text-xl font-bold text-fg tabular">{formatNumber(value)}</dd>
            </div>
          ))}
        </dl>
        <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label} className="flex gap-2 border-b border-border-subtle pb-2">
              <dt className="shrink-0 text-fg-muted">{label}:</dt>
              <dd className="min-w-0 break-words font-medium text-fg">{value || <span className="font-normal text-fg-subtle">مو مسجّل</span>}</dd>
            </div>
          ))}
        </dl>
        {branch.notes && <p className="whitespace-pre-line rounded-md bg-surface-muted p-3 text-sm text-fg">{branch.notes}</p>}
      </Card>

      <Card className="space-y-4">
        <CardHeader title="القاعات" description="سعة كل قاعة وتجهيزاتها والحصص الجاية فيها." actions={<Can permission="classrooms.create"><Button size="sm" icon={<Plus size={14} aria-hidden />} onClick={onAddRoom}>ضيف قاعة</Button></Can>} />
        {branch.classrooms.length === 0 ? (
          <EmptyState compact title="للحين ما فيه قاعات" description="ضيف أول قاعة في هذا الفرع." />
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {branch.classrooms.map((room) => (
              <li key={room.id} className="space-y-3 rounded-lg border border-border p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-fg">{room.name}</h4>
                    <p className="text-xs text-fg-muted">
                      {roomTypeLabel(room.room_type)}
                      {room.floor && ` · الدور ${room.floor}`}
                      {room.code && ' · '}
                      {room.code && <span className="ltr-isolate">{room.code}</span>}
                    </p>
                  </div>
                  <Badge size="sm" variant={room.status === 'active' ? 'success' : 'danger'}>{room.status === 'active' ? 'متاحة' : 'موقوفة'}</Badge>
                </div>
                <p className="text-sm text-fg">
                  <b className="tabular">{formatNumber(room.capacity)}</b> مقعد
                  <span className="mx-2 text-fg-subtle">·</span>
                  <b className="tabular">{formatNumber(room.upcoming_sessions_count ?? 0)}</b> حصة جاية
                </p>
                {room.equipment && room.equipment.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {room.equipment.map((item) => (
                      <Badge key={item} size="sm">{item}</Badge>
                    ))}
                  </div>
                )}
                {room.notes && <p className="text-sm text-fg-muted">{room.notes}</p>}
                <div className="flex gap-2 border-t border-border-subtle pt-3">
                  <Can permission="classrooms.update"><Button size="sm" variant="ghost" onClick={() => onEditRoom(room)}>تعديل</Button></Can>
                  <Can permission="classrooms.delete"><Button size="sm" variant="ghost" className="text-danger" onClick={() => onDeleteRoom(room)}>حذف</Button></Can>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
