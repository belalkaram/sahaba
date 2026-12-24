'use client';

import React, { useState } from 'react';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { Modal } from '../../components/ui/modal';
import { Select } from '../../components/ui/select';
import { Switch } from '../../components/ui/switch';
import { Textarea } from '../../components/ui/textarea';
import { apiMessage } from '../../lib/api-message';
import { educationApi } from '../../lib/education-api';
import type { CourseModule, Lesson } from '../../types';

/** ISO moment -> the value of a `datetime-local` field in the user's own time. */
function toLocalField(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
const toIso = (field: string) => (field ? new Date(field).toISOString() : null);

interface LessonEditorProps {
  lesson: Lesson;
  modules: CourseModule[];
  onClose: () => void;
  onSaved: () => void;
}

/** Edits one lesson, and when students may open it (ORG-5). */
export function LessonEditor({ lesson, modules, onClose, onSaved }: LessonEditorProps) {
  const [form, setForm] = useState({
    title: lesson.title,
    module_id: lesson.module_id ?? '',
    content: lesson.content ?? '',
    minutes: lesson.duration_seconds ? String(Math.round(lesson.duration_seconds / 60)) : '',
    is_free_preview: Boolean(lesson.is_free_preview),
    from: toLocalField(lesson.available_from),
    until: toLocalField(lesson.available_until),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((prev) => ({ ...prev, [key]: value }));
  const badDates = Boolean(form.from && form.until && form.until <= form.from);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (badDates) return;
    setBusy(true);
    setError(null);
    try {
      await educationApi.updateLesson(lesson.id, {
        title: form.title.trim(),
        module_id: form.module_id || null,
        content: form.content,
        ...(form.minutes ? { duration_seconds: Number(form.minutes) * 60 } : {}),
        is_free_preview: form.is_free_preview,
        available_from: toIso(form.from),
        available_until: toIso(form.until),
      });
      onSaved();
    } catch (err) {
      setError(apiMessage(err, 'ما قدرنا نحفظ الدرس.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="عدّل الدرس"
      subtitle={lesson.title}
      size="lg"
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={busy}>إلغاء</Button>
          <Button variant="primary" type="submit" form="lesson-editor" disabled={busy || badDates || !form.title.trim()} isLoading={busy}>احفظ</Button>
        </>
      }
    >
      <form id="lesson-editor" onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="عنوان الدرس" required maxLength={255} value={form.title} onChange={(e) => set('title', e.target.value)} />
          <Select
            label="الوحدة"
            value={form.module_id}
            onValueChange={(v) => set('module_id', v)}
            options={[{ value: '', label: 'بدون وحدة' }, ...modules.map((m) => ({ value: m.id, label: m.title }))]}
          />
          <Input label="يفتح في (اختياري)" type="datetime-local" value={form.from} onChange={(e) => set('from', e.target.value)} />
          <Input
            label="يقفل في (اختياري)"
            type="datetime-local"
            value={form.until}
            onChange={(e) => set('until', e.target.value)}
            error={badDates ? 'وقت القفل لازم يكون بعد وقت الفتح.' : undefined}
          />
          <Input label="المدة بالدقايق" type="number" min={1} value={form.minutes} onChange={(e) => set('minutes', e.target.value)} />
        </div>
        <p className="text-xs text-fg-muted">بعد وقت القفل ما يقدر الطالب يفتح الفيديو ولا الملفات، حتى لو اشتراكه ساري. اتركهم فاضيين إذا ما تبي وقت محدد.</p>
        <Switch checked={form.is_free_preview} onChange={(v) => set('is_free_preview', v)} label="معاينة مجانية" description="يفتح للطالب بدون باقة، بس داخل الوقت اللي حددته." />
        <Textarea label="ملاحظات الدرس أو نصه" rows={4} value={form.content} onChange={(e) => set('content', e.target.value)} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      </form>
    </Modal>
  );
}
