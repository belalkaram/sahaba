'use client';

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { billingApi, PackageItem, type PackageInstalmentPlanSummary, type PaymentSettings } from '../../../../../lib/billing-api';
import { Switch } from '../../../../../components/ui/switch';
import { Card } from '../../../../../components/ui/card';
import { Button } from '../../../../../components/ui/button';
import { Input } from '../../../../../components/ui/input';
import { SkeletonCard } from '../../../../../components/ui/skeleton';
import {
  CreditCardIcon,
  CheckCircleIcon,
  AlertCircleIcon,
  FileTextIcon,
  IconBack,
} from '../../../../../components/icons';
import { formatNumber } from '../../../../../lib/format';
import { ApiError } from '../../../../../lib/api-client';
import { DataState } from '../../../../../components/ui/data-state';
import { currencyLabel } from '../../../../../lib/dialect';

interface PageProps {
  params: Promise<{ id: string }>;
}

export default function StudentPlanPaymentPage({ params }: PageProps) {
  const resolvedParams = use(params);
  const packageId = resolvedParams.id;

  const [pkg, setPkg] = useState<PackageItem | null>(null);
  const [instalmentPlan, setInstalmentPlan] = useState<PackageInstalmentPlanSummary | null>(null);
  const [payInInstalments, setPayInInstalments] = useState(false);
  const [bankInfo, setBankInfo] = useState<PaymentSettings | null>(null);
  const accepted = bankInfo?.accepted_methods ?? [];

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Form State
  const [periodMonth, setPeriodMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [paymentMethod, setPaymentMethod] = useState<'instapay' | 'bank_transfer' | 'cash'>('bank_transfer');
  const [senderPhone, setSenderPhone] = useState('');
  const [referenceCode, setReferenceCode] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      try {
        setLoading(true);
        setLoadFailed(false);
        const [pkgData, pricingData, instRes] = await Promise.all([
          // Only a real 404 means "package does not exist"; any other failure is a load error.
          billingApi.getPackage(packageId).catch((err: unknown) => {
            if (err instanceof ApiError && err.status === 404) return null;
            throw err;
          }),
          billingApi.getPaymentSettings(),
          billingApi.getPackageInstalmentPlan(packageId).catch(() => null),
        ]);
        setPkg(pkgData);
        setBankInfo(pricingData);
        setInstalmentPlan(instRes?.plan?.is_active ? instRes.plan : null);
        // Start on the first method the academy accepts.
        if (pricingData.accepted_methods[0]) setPaymentMethod(pricingData.accepted_methods[0]);
      } catch {
        setLoadFailed(true);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, [packageId, reloadKey]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setError('حجم الملف لازم ما يزيد عن ٥ ميجابايت.');
      return;
    }

    setProofFile(file);
    setError(null);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        setProofPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    } else {
      setProofPreview(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pkg) return;

    if (paymentMethod !== 'cash' && !referenceCode.trim() && !proofFile) {
      setError('اكتب الرقم المرجعي للتحويل أو ارفع صورة الإيصال عشان نتأكد.');
      return;
    }

    try {
      setSubmitting(true);
      setError(null);

      const formData = new FormData();
      formData.append('package_id', pkg.id);
      formData.append('period_month', periodMonth);
      // The server charges the package price (or part 1 when paying in instalments); no amount is sent.
      if (payInInstalments && instalmentPlan?.is_active) {
        formData.append('pay_in_instalments', '1');
      }
      formData.append('payment_method', paymentMethod);
      if (senderPhone.trim()) {
        formData.append('sender_phone', senderPhone.trim());
      }
      if (referenceCode.trim()) {
        formData.append('reference_code', referenceCode.trim());
      }
      if (proofFile) {
        formData.append('proof', proofFile);
      }

      await billingApi.submitPaymentRequest(formData);
      setSuccess(true);
    } catch (err) {
      setError(
        err instanceof ApiError && err.code === 'PAYMENT_ALREADY_PENDING'
          ? 'عندك طلب دفع لنفس الباقة ونفس الشهر قيد المراجعة. انتظر رد الأكاديمية.'
          : 'صار خطأ وأنت ترسل طلب الدفع. تأكد من البيانات وجرّب مرة ثانية.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <SkeletonCard />
      </div>
    );
  }

  if (success) {
    return (
      <div className="max-w-xl mx-auto py-12 text-start">
        <Card className="p-8 text-center space-y-5 rounded-lg border-success/30 bg-surface shadow-xs">
          <div className="w-16 h-16 rounded-full bg-success-subtle text-success flex items-center justify-center mx-auto">
            <CheckCircleIcon size={36} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-fg">وصلنا طلب الدفع!</h2>
            <p className="text-xs sm:text-sm text-fg-muted mt-2 leading-relaxed">
              تم إرسال إيصال التحويل وبيانات السداد لشهر{' '}
              <span className="text-fg font-semibold font-mono">{periodMonth}</span> للإدارة عشان تراجعه وتعتمده، واشتراكك بيتفعّل أول ما يتطابق.
            </p>
          </div>
          <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link href="/student/payments" className="w-full sm:w-auto">
              <Button variant="primary" className="w-full">
                تابع طلباتي
              </Button>
            </Link>
            <Link href="/student/courses" className="w-full sm:w-auto">
              <Button variant="secondary" className="w-full">
                ارجع للمواد
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  if (loadFailed) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <DataState
          state="error"
          message="ما قدرنا نحمّل بيانات الباقة أو الحساب البنكي."
          onRetry={() => setReloadKey((k) => k + 1)}
        />
      </div>
    );
  }

  if (!pkg) {
    return (
      <div className="max-w-xl mx-auto py-12 text-center space-y-4">
        <p className="text-fg-muted">الباقة هذي مو موجودة أو انشالت.</p>
        <Link href="/student/plans">
          <Button variant="secondary">ارجع للباقات</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12 text-start">
      {/* Top Breadcrumb */}
      <div>
        <Link
          href="/student/plans"
          className="inline-flex items-center gap-1.5 text-xs text-fg-muted hover:text-fg transition-colors"
        >
          <IconBack size={14} />
          <span>ارجع للباقات</span>
        </Link>
      </div>

      {/* Package Header Card */}
      <div className="p-5 rounded-lg bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div>
          <span className="text-xs font-bold text-primary tracking-wider uppercase">
            الباقة اللي اخترتها
          </span>
          <h1 className="text-xl font-bold text-fg mt-0.5">{pkg.name}</h1>
          {pkg.description && (
            <p className="text-xs text-fg-muted mt-1 max-w-lg">{pkg.description}</p>
          )}
        </div>
        <div className="text-end bg-surface-raised px-4 py-2.5 rounded-md border border-border">
          <div className="text-xs text-fg-muted">المبلغ المطلوب</div>
          <div className="text-2xl font-bold text-primary font-mono">
            {formatNumber(pkg.price)} {currencyLabel(pkg.currency)}
          </div>
        </div>
      </div>

      {/* Feedback banner */}
      {error && (
        <div className="p-4 rounded-md border border-danger/30 bg-danger-subtle text-danger text-xs sm:text-sm flex items-center gap-2">
          <AlertCircleIcon size={18} className="shrink-0 text-danger" />
          <span>{error}</span>
        </div>
      )}

      {/* Payment Form Card */}
      <Card className="p-6 rounded-lg space-y-6 bg-surface border border-border shadow-xs">
        <form onSubmit={handleSubmit} className="space-y-6">
          {instalmentPlan?.is_active && (
            <div className="rounded-lg border border-primary/25 bg-primary-subtle/30 p-4 space-y-2">
              <Switch
                checked={payInInstalments}
                onChange={setPayInInstalments}
                label={`الدفع بالتقسيط (${formatNumber(instalmentPlan.instalment_count)} أقساط شهرية)`}
                description={`مبلغ القسط الأول الآن: ${formatNumber(instalmentPlan.amounts[0] ?? 0)} ${pkg.currency} — مهلة السماح ${formatNumber(instalmentPlan.grace_days)} أيام لكل قسط.`}
              />
            </div>
          )}
          {/* Step 1: Payment Method Selection */}
          <div className="space-y-3">
            <label className="text-xs font-bold text-fg uppercase tracking-wider block">
              ١. اختار طريقة الدفع:
            </label>
            {accepted.length === 0 && (
              <p role="alert" className="rounded-md bg-warning-subtle p-3 text-sm text-warning-subtle-fg">
                أكاديميتك للحين ما حددت وسائل الدفع، فما تقدر ترسل طلب دفع الحين. كلّم إدارة الأكاديمية.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  id: 'bank_transfer',
                  available: accepted.includes('bank_transfer'),
                  label: 'تحويل بنكي مباشر',
                  desc: 'إيداع أو تحويل على الحساب البنكي (IBAN)',
                },
                {
                  id: 'instapay',
                  available: accepted.includes('instapay'),
                  label: 'InstaPay (إنستاباي)',
                  desc: 'تحويل فوري على الحساب أو رقم الجوال',
                },
                {
                  id: 'cash',
                  available: accepted.includes('cash'),
                  label: 'كاش في الفرع',
                  desc: 'تدفع مباشرة في السنتر أو القاعة',
                },
              ].filter((m) => m.available).map((m) => {
                const isSelected = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as typeof paymentMethod)}
                    className={`p-3.5 rounded-xl border text-right transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-primary bg-primary-subtle text-fg shadow-xs'
                        : 'border-border bg-surface-raised/40 text-fg-muted hover:border-border hover:text-fg'
                    }`}
                  >
                    <div className="font-semibold text-xs text-fg">{m.label}</div>
                    <div className="text-xs text-fg-muted mt-1">{m.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Transfer Instructions Box */}
          <div className="p-4 rounded-md border border-border bg-surface-raised/50 space-y-2 text-xs text-fg-muted leading-relaxed">
            <div className="font-semibold text-fg flex items-center gap-1.5">
              <CreditCardIcon size={14} className="text-primary" />
              <span>بيانات وتعليمات التحويل:</span>
            </div>
            {paymentMethod === 'bank_transfer' && (
              <div className="space-y-1">
                {bankInfo?.bank_name || bankInfo?.iban ? (
                  <>
                    <p>
                      {bankInfo.bank_name && <>البنك: <span className="text-fg font-bold">{bankInfo.bank_name}</span></>}
                      {bankInfo.account_holder_name && (
                        <> — المستفيد: <span className="text-fg font-bold">{bankInfo.account_holder_name}</span></>
                      )}
                    </p>
                    {bankInfo.iban && (
                      <p>
                        رقم الآيبان (IBAN):{' '}
                        <span className="text-primary font-mono font-bold select-all">{bankInfo.iban}</span>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-warning">بيانات الحساب المصرفي لم تُضف بعد. تواصل مع الإدارة قبل التحويل.</p>
                )}
                {bankInfo?.instructions && (
                  <p className="whitespace-pre-line text-fg-muted pt-1 border-t border-border mt-1">
                    {bankInfo.instructions}
                  </p>
                )}
              </div>
            )}
            {paymentMethod === 'instapay' && (
              <div className="space-y-1">
                <p>
                  عنوان إنستاباي:{' '}
                  <span className="ltr-isolate font-mono font-bold text-primary select-all">{bankInfo?.instapay_address}</span>
                </p>
                {bankInfo?.instructions && <p className="whitespace-pre-line">{bankInfo.instructions}</p>}
                <p>بعد التحويل أرفق لقطة شاشة للإيصال واكتب الرقم المرجعي.</p>
              </div>
            )}
            {paymentMethod === 'cash' && (
              <div className="space-y-1">
                <p>ادفع نقداً لدى الأكاديمية، ثم سجّل رقم الإيصال هنا لمطابقة السجل.</p>
                {bankInfo?.instructions && <p className="whitespace-pre-line">{bankInfo.instructions}</p>}
              </div>
            )}
          </div>

          {/* Step 2: Verification Details */}
          <div className="space-y-4 pt-2 border-t border-border">
            <label className="text-xs font-bold text-fg uppercase tracking-wider block">
              2. بيانات الشهر والتأكيد:
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-medium text-fg-muted mb-1.5 block">
                  الشهر المراد سداده:
                </label>
                <Input
                  type="text"
                  placeholder="YYYY-MM (مثال: 2026-11)"
                  value={periodMonth}
                  onChange={(e) => setPeriodMonth(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-fg-muted mb-1.5 block">
                  رقم هاتف المُرسل / المحوّل:
                </label>
                <Input
                  placeholder="مثال: 0501234567"
                  value={senderPhone}
                  onChange={(e) => setSenderPhone(e.target.value)}
                  className="text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-fg-muted mb-1.5 block">
                  الرقم المرجعي للعملية:
                </label>
                <Input
                  placeholder="رقم المعاملة البنكية"
                  value={referenceCode}
                  onChange={(e) => setReferenceCode(e.target.value)}
                  className="text-xs font-mono"
                />
              </div>
            </div>

            {/* Proof Upload */}
            <div>
              <label className="text-xs font-medium text-fg-muted mb-1.5 block">
                مستند الإيصال / لقطة الشاشة (JPEG, PNG, PDF حتى 5 ميجابايت):
              </label>

              <div className="border-2 border-dashed border-border rounded-md p-5 text-center hover:border-primary/50 transition-colors bg-surface-sunken/40">
                <input
                  type="file"
                  id="proof-upload"
                  accept="image/jpeg,image/png,image/jpg,application/pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label htmlFor="proof-upload" className="cursor-pointer block space-y-2">
                  <div className="w-10 h-10 rounded-full bg-primary-subtle text-primary flex items-center justify-center mx-auto">
                    <FileTextIcon size={20} />
                  </div>
                  <div className="text-xs text-fg font-medium">
                    {proofFile ? proofFile.name : 'اضغط لاختيار ملف الإيصال أو اسحبه هنا'}
                  </div>
                  <div className="text-xs text-fg-muted">
                    {proofFile
                      ? `${formatNumber(proofFile.size / 1024 / 1024, 2)} MB`
                      : 'يقبل JPG أو PNG أو PDF، وأقصى حجم ٥ ميجابايت'}
                  </div>
                </label>
              </div>

              {/* Image Preview */}
              {proofPreview && (
                <div className="mt-3 p-2 rounded-sm border border-border bg-surface inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={proofPreview}
                    alt="شوف الإيصال"
                    className="max-h-40 rounded-xs object-contain"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Submit CTA */}
          <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
            <Link href="/student/plans">
              <Button variant="secondary" type="button" disabled={submitting}>
                إلغاء
              </Button>
            </Link>
            <Button
              variant="primary"
              type="submit"
              disabled={submitting || accepted.length === 0}
              isLoading={submitting}
              className="px-6"
            >
              أرسل طلب الدفع للمراجعة
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
