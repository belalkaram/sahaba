'use client';

import { useCan } from '../../../hooks/useCan';
import { Can } from '../../../components/guards/Can';
import React, { useCallback, useEffect, useState } from 'react';
import { MapPin, Phone, Plus } from 'lucide-react';
import { Badge } from '../../../components/ui/badge';
import { Button } from '../../../components/ui/button';
import { DataState } from '../../../components/ui/data-state';
import { EmptyState } from '../../../components/ui/empty-state';
import { PageHeader } from '../../../components/ui/page-header';
import { useConfirm } from '../../../components/ui/confirm-dialog';
import { useToast } from '../../../components/ui/toast';
import { BranchDetails } from '../../../features/branches/branch-details';
import { BranchFormModal } from '../../../features/branches/branch-form-modal';
import { ClassroomFormModal } from '../../../features/branches/classroom-form-modal';
import { adminApi, type Branch, type BranchInput, type Classroom, type ClassroomInput } from '../../../lib/admin-api';
import { cn } from '../../../lib/cn';
import { formatNumber } from '../../../lib/format';

/** `item: null` = a new one. */
type Editing = { kind: 'branch'; item: Branch | null } | { kind: 'room'; item: Classroom | null } | null;

export default function BranchesPage() {
  const canCreate = useCan('branches.create');
  const toast = useToast();
  const confirm = useConfirm();
  const [branches, setBranches] = useState<Branch[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);

  // The list carries the rooms and the counters, so every change simply reloads it.
  const load = useCallback(async () => {
    try {
      setBranches(await adminApi.getBranches());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const selected = branches?.find((b) => b.id === selectedId) ?? branches?.[0] ?? null;

  const saveBranch = async (input: BranchInput) => {
    const current = editing?.kind === 'branch' ? editing.item : null;
    try {
      const saved = current ? await adminApi.updateBranch(current.id, input) : await adminApi.createBranch(input);
      setSelectedId(saved.id);
      setEditing(null);
      toast.success(current ? 'انحفظت بيانات الفرع' : 'انضاف الفرع');
      await load();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ الفرع');
    }
  };

  const saveRoom = async (input: ClassroomInput) => {
    if (!selected) return;
    const current = editing?.kind === 'room' ? editing.item : null;
    try {
      if (current) await adminApi.updateClassroom(current.id, input);
      else await adminApi.createClassroom(selected.id, input);
      setEditing(null);
      toast.success(current ? 'انحفظت بيانات القاعة' : 'انضافت القاعة');
      await load();
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ القاعة');
    }
  };

  const remove = async (name: string, what: 'الفرع' | 'القاعة', action: () => Promise<void>) => {
    if (!(await confirm({ title: `حذف ${what}`, description: `متأكد تبي تحذف «${name}»؟`, confirmText: 'حذف' }))) return;
    try {
      await action();
      toast.success(`انحذف: ${name}`);
      await load();
    } catch (err) {
      toast.fromError(err, `ما قدرنا نحذف ${what}`);
    }
  };

  const removeBranch = (branch: Branch) => {
    // The API refuses a branch that still has rooms; say why before asking.
    if (branch.classrooms_count > 0) {
      toast.info('احذف قاعات الفرع أول، وبعدها تقدر تحذفه.');
      return;
    }
    void remove(branch.name, 'الفرع', () => adminApi.deleteBranch(branch.id));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="الفروع والقاعات"
        description="كل فرع وبياناته ومسؤوله، وقاعاته وسعتها وتجهيزاتها."
        actions={<Can permission="branches.create"><Button icon={<Plus size={16} aria-hidden />} onClick={() => setEditing({ kind: 'branch', item: null })}>فرع جديد</Button></Can>}
      />

      {failed ? (
        <DataState state="error" message="ما قدرنا نحمّل الفروع" onRetry={() => void load()} />
      ) : !branches ? (
        <DataState state="loading" message="نجيب الفروع والقاعات..." />
      ) : !selected ? (
        <EmptyState title="ما فيه فروع للحين" description="ضيف أول فرع، وبعدها ضيف قاعاته." action={canCreate ? { label: 'فرع جديد', onClick: () => setEditing({ kind: 'branch', item: null }) } : undefined} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3">
            <h2 className="text-sm font-bold text-fg">قائمة الفروع ({formatNumber(branches.length)})</h2>
            {branches.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-pressed={b.id === selected.id}
                onClick={() => setSelectedId(b.id)}
                className={cn('block w-full space-y-2 rounded-lg border p-4 text-start transition-colors', b.id === selected.id ? 'border-primary bg-primary-subtle' : 'border-border bg-surface hover:border-border-strong')}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-bold text-fg">{b.name}</span>
                  {b.status !== 'active' && <Badge size="sm" variant="danger">موقوف</Badge>}
                </span>
                <span className="block text-sm text-fg-muted">
                  {formatNumber(b.classrooms_count)} قاعة · {formatNumber(Number(b.total_capacity ?? 0))} مقعد · {formatNumber(b.classes_count)} شعبة
                </span>
                {(b.city || b.address) && (
                  <span className="flex items-center gap-1.5 text-xs text-fg-muted">
                    <MapPin size={13} className="shrink-0" aria-hidden /> {[b.city, b.address].filter(Boolean).join('، ')}
                  </span>
                )}
                {b.contact_phone && (
                  <span className="flex items-center gap-1.5 text-xs text-fg-muted">
                    <Phone size={13} className="shrink-0" aria-hidden /> <span className="ltr-isolate">{b.contact_phone}</span>
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="lg:col-span-2">
            <BranchDetails
              branch={selected}
              onEdit={() => setEditing({ kind: 'branch', item: selected })}
              onDelete={() => removeBranch(selected)}
              onAddRoom={() => setEditing({ kind: 'room', item: null })}
              onEditRoom={(room) => setEditing({ kind: 'room', item: room })}
              onDeleteRoom={(room) => void remove(room.name, 'القاعة', () => adminApi.deleteClassroom(room.id))}
            />
          </div>
        </div>
      )}

      {editing?.kind === 'branch' && <BranchFormModal key={editing.item?.id ?? 'new'} branch={editing.item} onClose={() => setEditing(null)} onSave={saveBranch} />}
      {editing?.kind === 'room' && selected && <ClassroomFormModal key={editing.item?.id ?? 'new'} room={editing.item} branchName={selected.name} onClose={() => setEditing(null)} onSave={saveRoom} />}
    </div>
  );
}
