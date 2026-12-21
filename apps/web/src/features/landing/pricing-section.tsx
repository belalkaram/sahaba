import React from 'react';
import Link from 'next/link';
import { ArrowUpRight, Check, Circle, Ticket, UserCheck, type LucideIcon } from 'lucide-react';
import type { PublicPricing } from '../../lib/public-api';
import { PRICING_POINTS } from './content';
import { SectionHeading } from './story-sections';
import { buttonClasses } from '../../components/ui/button-styles';
import { IconNext } from '../../components/icons/directional';

const ICONS: Record<string, LucideIcon> = { UserCheck, Ticket, ArrowUpRight };

/**
 * How paying works (OD-39): the academy buys seat capacity, the student pays the platform nothing.
 * The headline comes from the API so it always matches what the platform actually charges.
 */
export function PricingSection({ pricing }: { pricing: PublicPricing | null }) {
  return (
    <section id="pricing" className="scroll-mt-24 py-20 lg:py-28" data-reveal-group>
      <div className="mx-auto max-w-[var(--content-max)] px-4 sm:px-6">
        <SectionHeading
          eyebrow="الاشتراك"
          title="تدفع على السعة، مو على كل حركة"
          description={pricing?.headline ?? 'الطالب ما يدفع للمنصة شي. الأكاديمية أو المدرس المستقل يشتري سعة المقاعد اللي يحتاجها وبس.'}
        />

        <div className="grid grid-cols-3 gap-2 sm:gap-4 md:gap-5">
          {PRICING_POINTS.map((point) => {
            const Icon = ICONS[point.icon] ?? Circle;
            return (
              <article key={point.title} className="min-w-0 rounded-xl border border-border bg-surface p-2 shadow-xs sm:p-4 md:p-6" data-reveal>
                {/* Icon beside the title at every width; phones drop the arch to leave room for the words. */}
                <div className="mb-2 flex items-start gap-1 sm:mb-3 sm:items-center sm:gap-3">
                  <span className="grid shrink-0 place-items-center text-primary max-sm:mt-0.5 sm:arch sm:h-14 sm:w-12 sm:bg-primary-subtle">
                    <Icon size={22} strokeWidth={1.75} className="h-3.5 w-3.5 sm:h-[22px] sm:w-[22px]" aria-hidden />
                  </span>
                  <h3 className="min-w-0 text-xs font-bold text-fg sm:text-base">{point.title}</h3>
                </div>
                <p className="text-[0.6875rem] leading-relaxed text-fg-muted sm:hidden">{point.short}</p>
                <p className="hidden text-sm leading-relaxed text-fg-muted sm:block">{point.text}</p>
              </article>
            );
          })}
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-xl border border-border bg-surface-muted/60 p-6 sm:flex-row" data-reveal>
          <ul className="grid gap-2 text-sm text-fg-muted sm:grid-cols-2">
            {['بدون رسوم إعداد', 'بدون عقد سنوي يربطك', 'الدعم بالعربي', 'ابدأ صغير وكبّر براحتك'].map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check size={15} className="shrink-0 text-success" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
          <Link href="/pricing" className={buttonClasses('secondary', 'lg', 'shrink-0')}>
            شوف تفاصيل الأسعار
            <IconNext size={16} />
          </Link>
        </div>
      </div>
    </section>
  );
}
