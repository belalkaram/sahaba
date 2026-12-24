'use client';

import { Can } from '../../../components/guards/Can';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { attendanceApi } from '../../../lib/attendance-api';
import { adminApi } from '../../../lib/admin-api';
import type { Branch, SchoolClass } from '../../../types';
import { BookOpenIcon, PlusIcon, SearchIcon, BuildingIcon, UsersIcon, IconBack } from '../../../components/icons';

import { partial } from '../../../lib/partial-failure';
import { useAuth } from '../../../context/auth-context';
import { Select } from '../../../components/ui/select';
import { Badge } from '../../../components/ui/badge';
import { ClassFormModal } from '../../../features/classes/class-form-modal';
import { formatNumber } from '../../../lib/format';
import { apiMessage } from '../../../lib/api-message';
export default function TeacherClassesPage() {
  const { permissions } = useAuth();
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  // Modal State
  const [isCreating, setIsCreating] = useState(false);

  const canBranches = 'branches.view' in permissions;
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const [classList, branchList] = await Promise.all([
        attendanceApi.getClasses(),
        (canBranches ? adminApi.getBranches().catch(partial([])) : Promise.resolve([])),
      ]);
      setClasses(classList);
      setBranches(branchList);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      setError(apiMessage(e, 'ما قدرنا نحمّل المجموعات.'));
    } finally {
      setLoading(false);
    }
  }, [canBranches]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredClasses = classes.filter((c) => {
    const matchesSearch =
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.code && c.code.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesBranch =
      selectedBranch === 'all' || c.branch_id === selectedBranch;

    return matchesSearch && matchesBranch && (!selectedCourse || c.course_id === selectedCourse) && (c.status === 'archived') === showArchived;
  });
  const subjects = [...new Map(classes.flatMap((c) => (c.course?.id ? [[c.course.id, c.course.title] as const] : []))).entries()];
  const archivedCount = classes.filter((c) => c.status === 'archived').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-5">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <UsersIcon size={24} className="text-primary" />
            الشعب
          </h1>
          <p className="text-sm text-secondary mt-1">
            سوّ مجموعاتك، حدد فروعها وقاعاتها، سجّل الطلاب فيها، وجدول الحصص.
          </p>
        </div>

        <Can permission="classes.create"><button
          onClick={() => setIsCreating(true)}
          className="inline-flex items-center gap-2 bg-primary hover:opacity-90 text-primary-foreground font-semibold px-4 py-2.5 rounded-lg text-xs transition-opacity shadow-md shadow-primary/20 shrink-0"
        >
          <PlusIcon size={16} />
          مجموعة جديدة
        </button></Can>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-card border border-border p-3 rounded-xl shadow-sm">
        <div className="relative w-full sm:w-80">
          <SearchIcon size={16} className="absolute start-3.5 top-1/2 -translate-y-1/2 text-secondary pointer-events-none" />
          <input
            type="text"
            placeholder="دوّر بالاسم أو الكود..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-background border border-border rounded-lg ps-9 pe-3 py-2 text-xs text-foreground placeholder:text-secondary/60 focus:outline-none focus:ring-1 focus:ring-primary transition-all"
          />
        </div>

        {subjects.length > 0 && (
          <Select
            className="sm:w-48"
            aria-label="تصفية حسب المادة"
            value={selectedCourse}
            onValueChange={setSelectedCourse}
            options={[{ value: '', label: 'كل المواد' }, ...subjects.map(([value, label]) => ({ value, label }))]}
          />
        )}
        {(archivedCount > 0 || showArchived) && (
          <button type="button" aria-pressed={showArchived} onClick={() => setShowArchived((v) => !v)} className="shrink-0 text-xs font-semibold text-primary hover:underline">
            {showArchived ? 'ارجع للنشطة' : `المؤرشفة (${formatNumber(archivedCount)})`}
          </button>
        )}
        {branches.length > 0 && (
          <div className="w-full sm:w-auto">
            <Select className="w-full sm:w-48"
              aria-label="تصفية حسب الفرع"
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
            >
              <option className="bg-surface text-fg py-1.5" value="all">كل الفروع</option>
              {branches.map((b) => (
                <option className="bg-surface text-fg py-1.5" key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {/* Error state */}
      {error && (
        <div className="p-4 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs font-semibold">
          {error}
        </div>
      )}

      {/* Loading state */}
      {loading && (
        <div className="py-20 text-center text-secondary text-sm">
          <div className="inline-block animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full mb-3" />
          <p>نجيب المجموعات...</p>
        </div>
      )}

      {/* Empty state */}
      {!loading && !error && filteredClasses.length === 0 && (
        <div className="p-12 text-center rounded-2xl bg-card border border-border">
          <UsersIcon size={40} className="mx-auto text-secondary/40 mb-3" />
          <h3 className="text-base font-bold text-foreground">ما فيه مجموعات</h3>
          <p className="text-xs text-secondary mt-1">
            {searchQuery || selectedBranch !== 'all'
              ? 'ما لقينا مجموعات تطابق بحثك.'
              : 'ابدأ وسوّ أول مجموعة، وسجّل فيها طلابك.'}
          </p>
          {!searchQuery && selectedBranch === 'all' && (
            <Can permission="classes.create"><button
              onClick={() => setIsCreating(true)}
              className="mt-4 inline-flex items-center gap-2 bg-primary text-primary-foreground font-semibold px-4 py-2 rounded-lg text-xs hover:opacity-90"
            >
              <PlusIcon size={14} />
              مجموعة جديدة
            </button></Can>
          )}
        </div>
      )}

      {/* Classes Grid */}
      {!loading && !error && filteredClasses.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredClasses.map((cls) => {
            const studentsCount = cls.students_count ?? cls.students?.length ?? 0;

            return (
              <div
                key={cls.id}
                className="flex flex-col justify-between rounded-2xl bg-card border border-border p-5 shadow-sm hover:shadow-md hover:border-primary/40 transition-all group"
              >
                <div>
                  {/* Badges Bar */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="font-mono text-xs font-bold text-primary-subtle-fg px-2.5 py-1 rounded-sm bg-primary/10 border border-primary/20">
                      {cls.code || 'CLASS'}
                    </span>
                    {cls.branch && (
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-secondary/10 text-secondary border border-border flex items-center gap-1">
                        <BuildingIcon size={11} />
                        {cls.branch.name}
                      </span>
                    )}
                  </div>

                  {/* Title */}
                  <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                    {cls.name}
                  </h3>

                  {cls.status === 'archived' && <Badge size="sm" variant="neutral" className="mt-2">مؤرشفة</Badge>}

                  {/* Teacher info */}
                  {cls.teacher?.user && (
                    <div className="mt-2 text-xs text-secondary">
                      المعلم: <strong className="text-foreground">{cls.teacher.user.name}</strong>
                    </div>
                  )}

                  {/* Stats */}
                  <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-border/60 text-xs text-secondary">
                    <div className="flex items-center gap-1.5">
                      <UsersIcon size={14} className="text-secondary/60" />
                      <span>{formatNumber(studentsCount)}{cls.capacity ? ` من ${formatNumber(cls.capacity)}` : ''} طالب</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <BookOpenIcon size={14} className="shrink-0 text-secondary/60" />
                      <span className="truncate">{cls.course?.title ?? 'بدون مادة'}</span>
                    </div>
                  </div>
                </div>

                {/* Card Action */}
                <div className="mt-5 pt-4 border-t border-border">
                  <Link
                    href={`/teacher/classes/${cls.id}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 bg-primary hover:opacity-90 text-primary-foreground font-semibold px-3 py-2 rounded-lg text-xs transition-opacity shadow-sm"
                  >
                    المجموعة وطلابها
                    <IconBack size={13} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ClassFormModal
        isOpen={isCreating}
        item={null}
        onClose={() => setIsCreating(false)}
        onSaved={() => {
          setIsCreating(false);
          void loadData();
        }}
      />
    </div>
  );
}
