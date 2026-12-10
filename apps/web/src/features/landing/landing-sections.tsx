import React from 'react';
import Link from 'next/link';
import { Quote } from 'lucide-react';
import { STEPS, TESTIMONIALS } from './content';
import { SectionHeading } from './story-sections';
import { buttonClasses } from '../../components/ui/button-styles';
import { IconNext } from '../../components/icons/directional';
import { SampleTag } from './sample-tag';
import { toArabicDigits } from '../../lib/format';

/*
 * Static landing sections, rendered on the server. The interactive ones are client islands in
 * their own files: role-features.tsx (role tabs) and faq.tsx (accordion).
 */

export function HowItWorks() {
  return (
    <section id="how" className="scroll-mt-24 bg-surface py-20 lg:py-28" data-reveal-group>
      <div className="mx-auto max-w-[var(--content-max)] px-4 sm:px-6">
        <SectionHeading eyebrow="تبدأ في يوم واحد" title="ثلاث خطوات وأكاديميتك شغّالة" />
        {/* Three steps side by side at every width (right to left in RTL); compact on phones. */}
        <ol className="relative grid grid-cols-3 gap-3 sm:gap-8">
          <span className="absolute inset-x-[16%] top-5 h-px bg-border-strong sm:top-7" aria-hidden />
          {STEPS.map((step, i) => (
            <li key={step.title} className="relative text-center" data-reveal>
              <span className="btn-primary relative mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full text-base font-bold sm:mb-5 sm:h-14 sm:w-14 sm:text-xl">
                {toArabicDigits(i + 1)}
              </span>
              <h3 className="mb-1.5 text-sm font-bold leading-snug text-fg sm:mb-2 sm:text-lg">{step.title}</h3>
              <p className="mx-auto max-w-xs text-xs leading-relaxed text-fg-muted sm:text-sm">{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Testimonials() {
  return (
    <section className="py-20 lg:py-28" data-reveal-group>
      <div className="mx-auto max-w-[var(--content-max)] px-4 sm:px-6">
        <SectionHeading eyebrow="من أهل الميدان" title="وش يقولون اللي جرّبوا سحابة" />
        <div className="grid gap-5 md:grid-cols-3">
          {TESTIMONIALS.map((t) => (
            <figure key={t.name} className="flex flex-col rounded-lg border border-border bg-surface p-6 shadow-sm" data-reveal>
              <Quote size={28} className="mb-4 text-accent" aria-hidden />
              <blockquote className="flex-1 text-base leading-relaxed text-fg">{t.quote}</blockquote>
              <figcaption className="mt-6 border-t border-border-subtle pt-4">
                <span className="block text-sm font-bold text-fg">{t.name}</span>
                <span className="block text-xs text-fg-muted">{t.role}</span>
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="mt-6 flex justify-center">
          <SampleTag show={TESTIMONIALS.some((t) => t.sample)} />
        </div>
      </div>
    </section>
  );
}

export function FinalCta() {
  return (
    <section className="px-4 py-20 sm:px-6" data-reveal-group>
      <div className="relative mx-auto max-w-[var(--content-max)] overflow-hidden rounded-2xl bg-gradient-brand px-6 py-14 text-center text-white shadow-xl sm:px-12" data-reveal>
        <span className="pattern-overlay [background-color:rgba(255,255,255,0.10)]" aria-hidden />
        <div className="relative mx-auto max-w-2xl space-y-5">
          <h2 className="font-display text-3xl sm:text-4xl">جاهز تنقل أكاديميتك لسحابة؟</h2>
          <p className="text-base text-white/75">سجّل مؤسستك الحين، وضيف معلمينك وطلابك في دقايق.</p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link href="/register-school" className={buttonClasses('ghost', 'lg', 'bg-white! text-[var(--emerald-800)]! shadow-md hover:bg-white/90!')}>
              سجّل أكاديميتك
              <IconNext size={18} />
            </Link>
            <Link href="/contact" className={buttonClasses('ghost', 'lg', 'text-white hover:bg-white/10 hover:text-white')}>
              كلّم فريقنا
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
