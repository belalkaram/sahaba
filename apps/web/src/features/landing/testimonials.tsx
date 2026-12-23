'use client';

import React, { useState } from 'react';
import { Pause, Play, Quote } from 'lucide-react';
import { TESTIMONIALS } from './content';
import { SectionHeading } from './story-sections';
import { SampleTag } from './sample-tag';
import { buttonClasses } from '../../components/ui/button-styles';

/** One set is ~1000px wide; the loop shifts by one set, so the other four always cover a 4K screen. */
const COPIES = 5;

/**
 * Testimonials in one row that moves right to left by itself (globals.css: .testimonial-track).
 * It stops while hovered, held by a finger, focused, or paused with the button. With reduced
 * motion the copies are not shown and the row is a normal swipeable list.
 */
export function Testimonials() {
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const release = () => setHeld(false);

  return (
    <section className="overflow-hidden py-20 lg:py-28" data-reveal-group>
      <div className="mx-auto max-w-[var(--content-max)] px-4 sm:px-6">
        <SectionHeading eyebrow="من أهل الميدان" title="وش يقولون اللي جرّبوا سحابة" />
      </div>

      <div data-reveal>
        <div
          role="region"
          aria-label="آراء العملاء"
          tabIndex={0}
          data-paused={paused || held || undefined}
          onPointerDown={(e) => e.pointerType !== 'mouse' && setHeld(true)}
          onPointerUp={release}
          onPointerCancel={release}
          onPointerLeave={release}
          className="testimonial-marquee overflow-hidden py-2 motion-reduce:snap-x motion-reduce:overflow-x-auto"
        >
          <div className="testimonial-track flex w-max motion-reduce:mx-auto">
            {Array.from({ length: COPIES }, (_, copy) => (
              <ul key={copy} aria-hidden={copy > 0 || undefined} className={copy > 0 ? 'flex motion-reduce:hidden' : 'flex'}>
                {TESTIMONIALS.map((t) => (
                  <li key={t.name} className="w-[18.5rem] snap-center pe-4 sm:w-[23rem] sm:pe-5">
                    <figure className="flex h-full flex-col rounded-lg border border-border bg-surface p-5 shadow-sm sm:p-6">
                      <Quote size={28} className="mb-4 text-accent" aria-hidden />
                      <blockquote className="flex-1 text-base leading-relaxed text-fg">{t.quote}</blockquote>
                      <figcaption className="mt-6 border-t border-border-subtle pt-4">
                        <span className="block text-sm font-bold text-fg">{t.name}</span>
                        <span className="block text-xs text-fg-muted">{t.role}</span>
                      </figcaption>
                    </figure>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3 px-4">
          <button type="button" onClick={() => setPaused((v) => !v)} className={buttonClasses('ghost', 'md', 'motion-reduce:hidden')}>
            {paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
            {paused ? 'شغّل الحركة' : 'وقّف الحركة'}
          </button>
          <SampleTag show={TESTIMONIALS.some((t) => t.sample)} />
        </div>
      </div>
    </section>
  );
}
