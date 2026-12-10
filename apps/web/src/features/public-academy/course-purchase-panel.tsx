'use client';

import React from 'react';
import Link from 'next/link';
import { CreditCard, PlayCircle, Sparkles } from 'lucide-react';
import type { AcademyProfile, PublicCourse } from '../../lib/public-api';
import { Badge } from '../../components/ui/badge';
import { buttonClasses } from '../../components/ui/button-styles';
import { formatNumber } from '../../lib/format';
import { tokenStore } from '../../lib/token-store';

const CYCLE_LABELS: Record<string, string> = {
  monthly: 'شهري',
  term: 'فصل دراسي',
  yearly: 'سنوي',
  one_time: 'دفعة واحدة (وصول مفتوح)',
};

const METHOD_LABELS: Record<string, string> = {
  bank_transfer: 'تحويل بنكي',
  instapay: 'InstaPay',
  cash: 'نقدي',
};

/**
 * SEG-5 / SEG-9 (ADR-012 §6): direct purchase offers on the public course page.
 * Price and currency come strictly from the server-side package list.
 */
export function CoursePurchasePanel({ academy, course }: { academy: AcademyProfile; course: PublicCourse }) {
  const isCreator = academy.type === 'content_creator';
  const signedInHere =
    typeof window !== 'undefined' &&
    Boolean(tokenStore.getToken()) &&
    tokenStore.getTenant() === academy.slug;

  const offers = course.offers ?? [];
  const methods = course.payment_methods ?? [];

  const buyHref = (packageId: string) => {
    const payPath = `/student/plans/${packageId}/pay`;
    if (signedInHere) return payPath;
    if (isCreator) return `/a/${academy.slug}/signup?next=${encodeURIComponent(payPath)}`;
    return `/login?tenant=${encodeURIComponent(academy.slug)}`;
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-surface p-5">
      <div className="flex items-center gap-3 text-fg-muted">
        <PlayCircle size={18} aria-hidden />
        <span>{formatNumber(course.lesson_count ?? 0)} درس</span>
      </div>

      {course.teacher && (
        <Link href={`/a/${academy.slug}/teachers/${course.teacher.id}`} className="block text-sm">
          <span className="text-fg-subtle">{isCreator ? 'المقدّم: ' : 'المعلم: '}</span>
          <span className="font-semibold text-primary hover:underline">{course.teacher.name}</span>
        </Link>
      )}

      {offers.length > 0 ? (
        <div className="space-y-3 border-t border-border-subtle pt-4">
          <p className="flex items-center gap-1.5 text-xs font-bold text-fg">
            <Sparkles size={14} className="text-primary" aria-hidden /> الباقات المتاحة لهذا المحتوى
          </p>
          {offers.map((offer) => (
            <div key={offer.package_id} className="space-y-2.5 rounded-lg border border-border bg-surface-raised p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-fg">{offer.name}</p>
                  {offer.description && <p className="mt-0.5 text-xs text-fg-muted">{offer.description}</p>}
                </div>
                <Badge variant="info" size="sm">
                  {CYCLE_LABELS[offer.billing_cycle] ?? offer.billing_cycle}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-lg font-extrabold text-primary">
                  {formatNumber(offer.price)} <span className="text-xs font-semibold text-fg-muted">{offer.currency}</span>
                </p>
                <Link href={buyHref(offer.package_id)} className={buttonClasses('primary', 'sm')}>
                  اشترك الآن
                </Link>
              </div>
            </div>
          ))}

          {methods.length > 0 && (
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-fg-muted">
              <CreditCard size={14} aria-hidden />
              <span>وسائل الدفع المقبولة:</span>
              {methods.map((m) => METHOD_LABELS[m] ?? m).join(' · ')}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2 pt-2">
          {isCreator && academy.accepts_registrations ? (
            <Link href={`/a/${academy.slug}/signup`} className={buttonClasses('primary', 'lg', 'w-full')}>
              أنشئ حسابك وانضم الآن
            </Link>
          ) : (
            <Link href={`/login?tenant=${encodeURIComponent(academy.slug)}`} className={buttonClasses('primary', 'lg', 'w-full')}>
              سجّل دخولك وانضم
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
