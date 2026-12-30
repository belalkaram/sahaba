'use client';

/**
 * R7A — Admin Packages & Pricing Management Page
 * Modularized into features/packages/components (< 200 lines).
 */

import { Can } from '../../../components/guards/Can';
import React, { useEffect, useState, useMemo } from 'react';
import { billingApi, PackageItem, type PackageCourseOption } from '../../../lib/billing-api';
import { Card } from '../../../components/ui/card';
import { Button } from '../../../components/ui/button';
import { Tabs } from '../../../components/ui/tabs';
import { PageHeader } from '../../../components/ui/page-header';
import { FilterBar } from '../../../components/ui/filter-bar';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog';
import { PackageStats } from '../../../features/packages/components/package-stats';
import { PackageTable } from '../../../features/packages/components/package-table';
import {
  PackageFormModal,
  PackageFormData,
} from '../../../features/packages/components/package-form-modal';
import { InstalmentPlanModal } from '../../../features/packages/components/instalment-plan-modal';

import { X } from 'lucide-react';
import { apiMessage } from '../../../lib/api-message';
import { defaultCurrency } from '../../../lib/dialect';
const initialFormData: PackageFormData = {
  name: '',
  code: '',
  description: '',
  price: 0,
  currency: defaultCurrency(),
  billing_cycle: 'custom',
  duration_months: 1,
  duration_days: 0,
  entitlements: [],
};

export default function AdminPackagesPage() {
  const [packages, setPackages] = useState<PackageItem[]>([]);
  const [courses, setCourses] = useState<PackageCourseOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [search, setSearch] = useState('');

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [editingPackage, setEditingPackage] = useState<PackageItem | null>(null);
  const [archivingPackage, setArchivingPackage] = useState<PackageItem | null>(null);
  const [instalmentPackage, setInstalmentPackage] = useState<PackageItem | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState<PackageFormData>(initialFormData);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [pkgs, crs] = await Promise.all([
        billingApi.getPackages('all'),
        billingApi.getPackageCourseOptions(),
      ]);
      setPackages(pkgs);
      setCourses(crs);
    } catch {
      setFeedback({ type: 'error', text: 'ما قدرنا نحمّل الباقات أو المواد.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const stats = useMemo(() => {
    const total = packages.length;
    const active = packages.filter((p) => p.status === 'active').length;
    const archived = packages.filter((p) => p.status === 'archived').length;
    const avgPrice = active > 0
      ? Math.round(
          packages
            .filter((p) => p.status === 'active')
            .reduce((sum, p) => sum + Number(p.price || 0), 0) / active
        )
      : 0;
    return { total, active, archived, avgPrice };
  }, [packages]);

  const filteredPackages = useMemo(() => {
    return packages.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const nameMatch = p.name.toLowerCase().includes(q);
        const codeMatch = p.code ? p.code.toLowerCase().includes(q) : false;
        if (!nameMatch && !codeMatch) return false;
      }
      return true;
    });
  }, [packages, statusFilter, search]);

  const openCreateModal = () => {
    setFormData(initialFormData);
    setIsCreateModalOpen(true);
  };

  const openEditModal = (pkg: PackageItem) => {
    setEditingPackage(pkg);
    setFormData({
      name: pkg.name,
      code: pkg.code || '',
      description: pkg.description || '',
      price: Number(pkg.price || 0),
      currency: pkg.currency || defaultCurrency(),
      billing_cycle: pkg.billing_cycle || 'monthly',
      duration_months: pkg.duration_months ?? 0,
      duration_days: pkg.duration_days ?? 0,
      entitlements: (pkg.entitlements || []).map((e) =>
        typeof e === 'string' ? e : e.entitlement_key
      ),
    });
  };

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    if (formData.billing_cycle === 'custom' && formData.duration_months + formData.duration_days < 1) return; // the form shows why
    setIsSubmitting(true);
    try {
      if (editingPackage) {
        await billingApi.updatePackage(editingPackage.id, formData);
        setFeedback({ type: 'success', text: `تحدّثت الباقة "${formData.name}" بنجاح.` });
        setEditingPackage(null);
      } else {
        await billingApi.createPackage(formData);
        setFeedback({ type: 'success', text: `انضافت الباقة الجديدة "${formData.name}" بنجاح.` });
        setIsCreateModalOpen(false);
      }
      await loadData();
    } catch (err) {
      setFeedback({ type: 'error', text: apiMessage(err, 'صار خطأ وإحنا نحفظ الباقة. جرّب بعد شوي.') });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchive = async () => {
    if (!archivingPackage) return;
    setIsSubmitting(true);
    try {
      await billingApi.archivePackage(archivingPackage.id);
      setFeedback({ type: 'success', text: `انأرشفت الباقة "${archivingPackage.name}" بنجاح.` });
      setArchivingPackage(null);
      await loadData();
    } catch {
      setFeedback({ type: 'error', text: 'ما قدرنا نأرشف الباقة.' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 text-start">
      <PageHeader
        title="الباقات"
        description="سوّ باقاتك، وحدد مدة كل باقة بالشهور والأيام اللي تناسبك، ووش يدخل فيها."
        breadcrumbs={[
          { label: 'الرئيسية', href: '/admin' },
          { label: 'الباقات' },
        ]}
        actions={
          <Can permission="packages.create"><Button variant="primary" onClick={openCreateModal}>
            باقة جديدة
          </Button></Can>
        }
      />

      {feedback && (
        <div
          className={`p-3 rounded-lg text-xs font-semibold flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-success-subtle text-success-subtle-fg border border-success/30'
              : 'bg-danger-subtle text-danger-subtle-fg border border-danger/30'
          }`}
        >
          <span>{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-xs font-bold px-2" aria-label="إغلاق"><X size={16} strokeWidth={1.75} aria-hidden /></button>
        </div>
      )}

      <PackageStats {...stats} />

      <Card className="p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Tabs
            tabs={[
              { id: 'active', label: 'الباقات النشطة' },
              { id: 'all', label: 'كل الباقات' },
              { id: 'archived', label: 'المؤرشفة' },
            ]}
            activeTab={statusFilter}
            onChange={(tab) => setStatusFilter(tab as any)}
          />

          <FilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="دوّر باسم الباقة أو الكود..."
          />
        </div>

        <PackageTable
          packages={filteredPackages}
          loading={loading}
          onEdit={openEditModal}
          onArchive={setArchivingPackage}
          onManageInstalments={setInstalmentPackage}
          onOpenCreate={openCreateModal}
        />
      </Card>

      <PackageFormModal
        isOpen={isCreateModalOpen || Boolean(editingPackage)}
        onClose={() => {
          setIsCreateModalOpen(false);
          setEditingPackage(null);
        }}
        onSubmit={handleCreateOrUpdate}
        formData={formData}
        onFormChange={setFormData}
        courses={courses}
        isLoading={isSubmitting}
        isEditing={Boolean(editingPackage)}
      />

      <ConfirmDialog
        isOpen={Boolean(archivingPackage)}
        onClose={() => setArchivingPackage(null)}
        onConfirm={handleArchive}
        title="تأرشف الباقة؟"
        description={`متأكد تبي تأرشف الباقة "${archivingPackage?.name}"؟ الطلاب الجدد ما بيقدرون يشتركون فيها.`}
        confirmText="أكّد الأرشفة"
        isLoading={isSubmitting}
      />

      <InstalmentPlanModal
        pkg={instalmentPackage}
        onClose={() => setInstalmentPackage(null)}
        onSaved={() => void loadData()}
      />
    </div>
  );
}
