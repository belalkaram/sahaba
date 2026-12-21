'use client';

import React, { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Checkbox } from '../../components/ui/checkbox';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Select } from '../../components/ui/select';
import { Switch } from '../../components/ui/switch';
import { Textarea } from '../../components/ui/textarea';
import type { Classroom, ClassroomInput } from '../../lib/admin-api';
import { normalizeDigits } from '../../lib/format';
import { EQUIPMENT, ROOM_TYPES, roomTypeLabel } from './labels';

/** Mount it only while open (with a `key`), so it always starts from the room it edits. */
export function ClassroomFormModal({ room, branchName, onClose, onSave }: { room: Classroom | null; branchName: string; onClose: () => void; onSave: (input: ClassroomInput) => Promise<void> }) {
  const [name, setName] = useState(room?.name ?? '');
  const [code, setCode] = useState(room?.code ?? '');
  const [floor, setFloor] = useState(room?.floor ?? '');
  const [capacity, setCapacity] = useState(String(room?.capacity ?? 30));
  const [roomType, setRoomType] = useState(roomTypeLabel(room?.room_type ?? 'classroom'));
  const [equipment, setEquipment] = useState<string[]>(room?.equipment ?? []);
  const [notes, setNotes] = useState(room?.notes ?? '');
  const [active, setActive] = useState((room?.status ?? 'active') === 'active');
  const [saving, setSaving] = useState(false);

  const seats = Number(normalizeDigits(capacity));
  const validSeats = Number.isInteger(seats) && seats >= 1;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validSeats) return;
    setSaving(true);
    try {
      await onSave({
        name: name.trim(),
        code: code.trim() || null,
        floor: floor.trim() || null,
        capacity: seats,
        room_type: roomType,
        equipment,
        notes: notes.trim() || null,
        status: active ? 'active' : 'inactive',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !saving && onClose()} title={room ? 'تعديل القاعة' : 'قاعة جديدة'} subtitle={`في فرع ${branchName}`} size="lg">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="اسم القاعة" required maxLength={255} placeholder="مثلاً: قاعة الخوارزمي" value={name} onChange={(e) => setName(e.target.value)} />
          <Input label="كود القاعة" dir="ltr" maxLength={50} placeholder="R101" value={code} onChange={(e) => setCode(e.target.value)} />
          <Input label="السعة (عدد المقاعد)" required inputMode="numeric" value={capacity} onChange={(e) => setCapacity(e.target.value)} error={validSeats ? undefined : 'اكتب عدد صحيح من ١ وفوق.'} />
          <Input label="الدور" maxLength={50} placeholder="مثلاً: الأول" value={floor} onChange={(e) => setFloor(e.target.value)} />
          <Select
            label="نوع القاعة"
            value={roomType}
            onChange={(e) => setRoomType(e.target.value)}
            options={[...new Set([...ROOM_TYPES, roomType])].map((value) => ({ value, label: value }))}
          />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-fg">التجهيزات</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[...new Set([...EQUIPMENT, ...equipment])].map((item) => (
              <Checkbox
                key={item}
                label={item}
                checked={equipment.includes(item)}
                onChange={() => setEquipment((list) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]))}
              />
            ))}
          </div>
        </fieldset>
        <Textarea label="ملاحظات" rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        <Switch checked={active} onChange={setActive} label="القاعة متاحة للحصص" />
        <div className="flex justify-end gap-3 border-t border-border pt-4">
          <Button variant="ghost" onClick={onClose} disabled={saving}>إلغاء</Button>
          <Button type="submit" isLoading={saving}>{room ? 'احفظ التعديلات' : 'ضيف القاعة'}</Button>
        </div>
      </form>
    </Modal>
  );
}
