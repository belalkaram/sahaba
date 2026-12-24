'use client';

import React, { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Select, type SelectOption } from '../../components/ui/select';
import { useToast } from '../../components/ui/toast';
import { formatNumber } from '../../lib/format';
import { scheduleApi, type ClassScheduleItem } from './api';

export interface ScheduleSlotModalProps {
  slot: ClassScheduleItem | null;
  days: SelectOption[];
  /** Null when the user may not list halls: the hall is then left as it is. */
  rooms: SelectOption[] | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Moves a weekly slot together with its coming sessions that nobody touched. */
export function ScheduleSlotModal({ slot, ...props }: ScheduleSlotModalProps) {
  return (
    <Modal isOpen={slot !== null} onClose={props.onClose} title="عدّل الموعد الأسبوعي" subtitle={slot?.school_class?.name} size="sm">
      {slot && <SlotForm key={slot.id} slot={slot} {...props} />}
    </Modal>
  );
}

function SlotForm({ slot, days, rooms, onClose, onSaved }: Omit<ScheduleSlotModalProps, 'slot'> & { slot: ClassScheduleItem }) {
  const toast = useToast();
  const [day, setDay] = useState(String(slot.day_of_week));
  const [from, setFrom] = useState(slot.start_time.slice(0, 5));
  const [to, setTo] = useState(slot.end_time.slice(0, 5));
  const [room, setRoom] = useState(slot.classroom_id ?? '');
  const [saving, setSaving] = useState(false);
  const backwards = from !== '' && to !== '' && to <= from;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (backwards) return;
    setSaving(true);
    try {
      const { moved_count, kept_count } = await scheduleApi.updateSchedule(slot.id, {
        day_of_week: Number(day),
        start_time: from,
        end_time: to,
        ...(rooms ? { classroom_id: room || null } : {}),
      });
      toast.success(
        'انحفظ الموعد',
        `انتقلت ${formatNumber(moved_count)} حصة جاية${kept_count > 0 ? `، وبقت ${formatNumber(kept_count)} حصة على موعدها لأنها متعدّلة أو بدأت` : ''}.`,
      );
      onSaved();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نعدّل الموعد');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <Select label="اليوم" options={days} value={day} onValueChange={setDay} />
      <div className="grid grid-cols-2 gap-3">
        <Input label="من" type="time" required value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="إلى" type="time" required value={to} onChange={(e) => setTo(e.target.value)} error={backwards ? 'لازم بعد البداية' : undefined} />
      </div>
      {rooms && <Select label="القاعة" options={[{ value: '', label: 'بدون قاعة محددة' }, ...rooms]} value={room} onValueChange={setRoom} />}
      <p className="text-xs text-fg-muted">الحصص الجاية اللي ما بدأت تنتقل للموعد الجديد، ويوصل الطلاب تنبيه.</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>إلغاء</Button>
        <Button type="submit" isLoading={saving} disabled={backwards}>احفظ الموعد</Button>
      </div>
    </form>
  );
}
