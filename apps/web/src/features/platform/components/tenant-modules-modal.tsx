'use client';

import React, { useEffect, useState } from 'react';
import { Modal } from '../../../components/ui/modal';
import { Button } from '../../../components/ui/button';
import { Badge } from '../../../components/ui/badge';
import type { Tenant } from '../../../types';
import { ApiError } from '../../../lib/api-client';
import { getErrorMessage } from '../../../lib/error-message';
import { platformApi, type PlatformModule } from '../../../lib/platform-api';
import { DataState } from '../../../components/ui/data-state';
import { enabledModules, initialModules, moduleAvailability } from '../lib/tenant-modules';
import { Layers, ArrowUpRight, CheckCircle2, ShieldAlert } from 'lucide-react';

import { Select } from '../../../components/ui/select';
export interface TenantModulesModalProps {
  tenant: Tenant | null;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updatedTenant: Tenant) => void;
}

const TYPE_LABELS: Record<string, string> = {
  individual_teacher: 'معلم مستقل',
  organization: 'مؤسسة تعليمية',
  content_creator: 'صانع محتوى',
};

/** The backend's own sentence for a refused change (e.g. MODULE_REQUIRED_BY_AUTH_MODE), or the field errors of a 422. */
function saveErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.status < 500 && err.code !== 'VALIDATION_FAILED' && err.message) return err.message;
  return getErrorMessage(err, fallback);
}

/** Mounted per tenant, so the draft and messages never carry over from one tenant to the next. */
export const TenantModulesModal: React.FC<TenantModulesModalProps> = ({ tenant, ...props }) =>
  tenant ? <ModulesDialog key={tenant.id} tenant={tenant} {...props} /> : null;

const ModulesDialog: React.FC<TenantModulesModalProps & { tenant: Tenant }> = ({
  tenant,
  isOpen,
  onClose,
  onUpdated,
}) => {
  const [catalog, setCatalog] = useState<PlatformModule[] | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Unsaved choice; null means "as stored". */
  const [draft, setDraft] = useState<string[] | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Upgrade state
  const [upgradeKind, setUpgradeKind] = useState('center');
  const [isUpgrading, setIsUpgrading] = useState(false);

  useEffect(() => {
    let isMounted = true;
    platformApi
      .getModules()
      .then((modules) => {
        if (!isMounted) return;
        if (Array.isArray(modules) && modules.length > 0) setCatalog(modules);
        else setCatalogError('الخادم ما رجّع قائمة الوحدات.');
      })
      .catch((err: unknown) => {
        if (isMounted) setCatalogError(getErrorMessage(err, 'ما قدرنا نحمّل قائمة الوحدات.'));
      });
    return () => {
      isMounted = false;
    };
  }, [attempt]);

  const retryCatalog = () => {
    setCatalogError(null);
    setAttempt((n) => n + 1);
  };

  const typeLabel = TYPE_LABELS[tenant.type] ?? tenant.type;
  const selectedModules = !catalog
    ? []
    : draft
      ? enabledModules(catalog, tenant.type, draft)
      : initialModules(catalog, tenant);

  const isIndividualTeacher = tenant.type === 'individual_teacher';

  const handleToggleModule = (key: string) => {
    setDraft(selectedModules.includes(key) ? selectedModules.filter((m) => m !== key) : [...selectedModules, key]);
  };

  const handleSaveModules = async () => {
    if (!catalog) return;
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await platformApi.updateModules(tenant.id, selectedModules);
      onUpdated(updated);
      setDraft(null);
      setSuccess('تم تحديث الوحدات والخدمات للمستأجر بنجاح');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: unknown) {
      setError(saveErrorMessage(err, 'فشل تحديث الوحدات.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConvertToOrganization = async () => {
    setIsUpgrading(true);
    setError(null);
    try {
      const updated = await platformApi.convertToOrganization(tenant.id, upgradeKind);
      onUpdated(updated);
      setSuccess('تمت ترقية المشترك إلى مؤسسة تعليمية بنجاح.');
      setTimeout(() => setSuccess(null), 3000);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'فشل ترقية المشترك.');
    } finally {
      setIsUpgrading(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={`إدارة الخدمات والوحدات: ${tenant.name}`}
      subtitle={`المعرف: ${tenant.slug} — النمط: ${typeLabel}`}
      size="lg"
    >
      <div className="space-y-6 text-start">
        {success && (
          <div role="status" className="p-3 rounded-lg bg-success/10 border border-success/20 text-success text-xs flex items-center gap-2">
            <CheckCircle2 size={16} />
            <span>{success}</span>
          </div>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-lg bg-danger/10 border border-danger/20 text-danger text-xs flex items-center gap-2">
            <ShieldAlert size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Upgrade section if individual teacher */}
        {isIndividualTeacher && (
          <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold text-fg flex items-center gap-1.5">
                  <ArrowUpRight size={14} className="text-primary" />
                  ترقية إلى مؤسسة تعليمية كاملة (OD-23)
                </h4>
                <p className="text-[0.6875rem] text-secondary mt-0.5">
                  يتيح إضافة مديرين ومسؤولي فروع وتعيين أدوار إدارية متعددة دون فقد أي بيانات سابقة.
                </p>
              </div>
              <Badge variant="neutral">معلم مستقل</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Select
                aria-label="نوع المؤسسة للترقية"
                value={upgradeKind}
                onChange={(e) => setUpgradeKind(e.target.value)}
              >
                <option className="bg-surface text-fg py-1.5" value="center">مركز تعليمي / سنتر (Center)</option>
                <option className="bg-surface text-fg py-1.5" value="academy">أكاديمية تعليمية (Academy)</option>
                <option className="bg-surface text-fg py-1.5" value="school">مدرسة (School)</option>
                <option className="bg-surface text-fg py-1.5" value="institute">معهد (Institute)</option>
              </Select>

              <Button
                size="sm"
                variant="primary"
                onClick={handleConvertToOrganization}
                isLoading={isUpgrading}
              >
                تنفيذ الترقية لمؤسسة
              </Button>
            </div>
          </div>
        )}

        {/* Modules selection */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-fg flex items-center gap-1.5">
              <Layers size={14} className="text-primary" />
              الوحدات والخدمات المفعّلة
            </h4>
            {catalog && (
              <span className="text-[0.6875rem] text-secondary">
                {selectedModules.length} وحدة مفعّلة
              </span>
            )}
          </div>

          <p className="text-xs text-fg-muted">
            إيقاف وحدة يخفي صفحاتها ويوقف استخدامها فقط، وما يحذف أي بيانات. ترجع البيانات كما هي عند إعادة التفعيل.
          </p>

          {!catalog && (
            <DataState
              state={catalogError ? 'error' : 'loading'}
              message={catalogError ?? 'نحمّل قائمة الوحدات...'}
              onRetry={retryCatalog}
            />
          )}

          {catalog && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pe-1">
              {catalog.map((m) => {
                const checked = selectedModules.includes(m.key);
                const availability = moduleAvailability(m, tenant.type);
                const isOpenToChange = availability === 'open';
                return (
                  <label
                    key={m.key}
                    className={`flex items-start gap-2.5 p-3 rounded-lg border transition-colors text-xs ${
                      isOpenToChange ? 'cursor-pointer' : 'cursor-not-allowed'
                    } ${checked ? 'border-primary/40 bg-primary/5' : 'border-border bg-surface'} ${
                      isOpenToChange && !checked ? 'hover:bg-surface-raised' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!isOpenToChange || isSaving}
                      onChange={() => handleToggleModule(m.key)}
                      className="mt-0.5 rounded border-border text-primary focus:ring-primary disabled:opacity-50"
                    />
                    <div className="min-w-0">
                      <span className="font-bold text-fg block">{m.label}</span>
                      <span className="text-[0.6875rem] text-secondary block mt-0.5">{m.description}</span>
                      {availability === 'locked' && (
                        <span className="text-[0.6875rem] text-fg-muted font-semibold block mt-1">أساسية، ما تنقفل</span>
                      )}
                      {availability === 'disallowed' && (
                        <span className="text-[0.6875rem] text-warning font-semibold block mt-1">
                          غير متاحة لحسابات «{typeLabel}»
                        </span>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Actions */}
        <div className="pt-4 border-t border-border flex items-center justify-end gap-2.5">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={isSaving}>
            إلغاء
          </Button>
          <Button variant="primary" size="sm" onClick={handleSaveModules} isLoading={isSaving} disabled={!catalog}>
            حفظ التغييرات
          </Button>
        </div>
      </div>
    </Modal>
  );
};
