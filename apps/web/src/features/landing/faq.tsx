'use client';

import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FAQ } from './content';
import { SectionHeading } from './story-sections';
import { cn } from '../../lib/cn';

/** Landing FAQ accordion. A client island because the open question is state. */
export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="scroll-mt-24 bg-surface py-20 lg:py-28" data-reveal-group>
      <div className="mx-auto max-w-3xl px-4 sm:px-6">
        <SectionHeading eyebrow="أسئلتكم" title="عندك سؤال؟ أكيد جوابه هنا" />
        <div className="divide-y divide-border rounded-lg border border-border" data-reveal>
          {FAQ.map((item, i) => (
            <div key={item.q}>
              <button
                type="button"
                onClick={() => setOpen(open === i ? null : i)}
                aria-expanded={open === i}
                aria-controls={`faq-answer-${i}`}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-start text-base font-semibold text-fg transition-colors hover:bg-surface-muted"
              >
                {item.q}
                <ChevronDown size={18} className={cn('shrink-0 text-fg-muted transition-transform duration-200', open === i && 'rotate-180')} aria-hidden />
              </button>
              <div
                id={`faq-answer-${i}`}
                inert={open !== i}
                className={cn('grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none', open === i ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}
              >
                <div className="overflow-hidden">
                  <p className="px-5 pb-5 text-sm leading-relaxed text-fg-muted">{item.a}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
