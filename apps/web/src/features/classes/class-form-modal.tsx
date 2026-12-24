'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Select } from '../../components/ui/select';
import { useToast } from '../../components/ui/toast';
import { useAuth } from '../../context/auth-context';
import { adminApi } from '../../lib/admin-api';
import { attendanceApi } from '../../lib/attendance-api';
import { educationApi } from '../../lib/education-api';
import { partial } from '../../lib/partial-failure';
import type { Branch, Course, SchoolClass } from '../../types';

export interface ClassFormModalProps {
  isOpen: boolean;
  /** Null = a new class. */
  item: SchoolClass | null;
  onClose: () => void;
  onSaved: () => void;
}

/** Create or edit a class: its subject, branch and capacity. The teacher follows the subject on the server. */
export function ClassFormModal({ isOpen, item, onClose, onSaved }: ClassFormModalProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={item ? 'عدّل الشعبة' : 'شعبة جديدة'}>
      <ClassForm key={item?.id ?? 'new'} item={item} onClose={onClose} onSaved={onSaved} />
    </Modal>
  );
}

function ClassForm({ item, onClose, onSaved }: Omit<ClassFormModalProps, 'isOpen'>) {
  const toast = useToast();
  const { permissions, tenant } = useAuth();
  const canBranches = 'branches.view' in permissions;
  const canCourses = 'courses.view' in permissions && (tenant?.modules ?? []).includes('online');
  const [courses, setCourses] = useState<Course[]>([]);
  const [branches, setBranches] = useState<Pick<Branch, 'id' | 'name'>[]>([]);
  const [name, setName] = useState(item?.name ?? '');
  const [code, setCode] = useState(item?.code ?? '');
  const [courseId, setCourseId] = useState(item?.course_id ?? '');
  const [branchId, setBranchId] = useState(item?.branch_id ?? '');
  const [capacity, setCapacity] = useState(item?.capacity ? String(item.capacity) : '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let stale = false;
    if (canCourses) void educationApi.getCourses().catch(partial([] as Course[])).then((list) => !stale && setCourses(list));
    if (canBranches) void adminApi.getBranches().catch(partial([])).then((list) => !stale && setBranches(list));
    return () => {
      stale = true;
    };
  }, [canCourses, canBranches]);

  // The current subject stays choosable even when it is not in the user's own list.
  const subjects = courses.map((c) => ({ value: c.id, label: c.title }));
  if (item?.course?.id && !subjects.some((s) => s.value === item.course!.id)) subjects.unshift({ value: item.course.id, label: item.course.title });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        code: code.trim() || null,
        branch_id: branchId || null,
        capacity: capacity ? Number(capacity) : null,
        ...(subjects.length > 0 ? { course_id: courseId || null } : {}),
      };
      if (item) await attendanceApi.updateClass(item.id, payload);
      else await attendanceApi.createClass({ ...payload, status: 'active' });
      toast.success(item ? 'انحفظت الشعبة' : 'انضافت الشعبة');
      onSaved();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ الشعبة');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <Input label="اسم الشعبة" required maxLength={255} placeholder="مثلاً: فيزياء - السبت والأربعاء ٤ العصر" value={name} onChange={(e) => setName(e.target.value)} />
      {subjects.length > 0 && (
        <Select label="المادة" helperText="معلم المادة يصير معلم الشعبة." options={[{ value: '', label: 'بدون مادة' }, ...subjects]} value={courseId} onValueChange={setCourseId} />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Input label="كود الشعبة" maxLength={50} dir="ltr" placeholder="PHY-G12-SAT" value={code} onChange={(e) => setCode(e.target.value)} />
        <Input label="السعة (اختياري)" type="number" inputMode="numeric" min={1} max={5000} placeholder="بدون حد" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
      </div>
      {branches.length > 0 && <Select label="الفرع" options={[{ value: '', label: 'بدون فرع' }, ...branches.map((b) => ({ value: b.id, label: b.name }))]} value={branchId} onValueChange={setBranchId} />}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose} disabled={saving}>إلغاء</Button>
        <Button type="submit" isLoading={saving} disabled={!name.trim()}>احفظ</Button>
      </div>
    </form>
  );
}
