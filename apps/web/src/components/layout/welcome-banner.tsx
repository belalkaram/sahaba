'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { greetingFor, type Greeting, type GreetingAudience } from '../../lib/greetings';

/**
 * One greeting per browser session, shown on the signed-in home pages. The last visit is
 * remembered per user on this device only (the API keeps no login history).
 */
export function WelcomeBanner({ userId, name, audience }: { userId: string; name: string; audience: GreetingAudience }) {
  const [greeting, setGreeting] = useState<Greeting | null>(null);

  useEffect(() => {
    const visitKey = `lms_last_visit:${userId}`;
    const sessionKey = `lms_greeting:${userId}`;
    let next: Greeting | null = null;
    try {
      const cached = sessionStorage.getItem(sessionKey);
      if (cached === 'closed') return;
      next = cached ? (JSON.parse(cached) as Greeting) : null;
    } catch {
      next = null;
    }
    if (!next) {
      let lastVisit: Date | null = null;
      try {
        const stored = localStorage.getItem(visitKey);
        lastVisit = stored ? new Date(stored) : null;
      } catch {
        lastVisit = null;
      }
      const now = new Date();
      next = greetingFor({ audience, name, lastVisit, now, seed: Math.random() });
      try {
        sessionStorage.setItem(sessionKey, JSON.stringify(next));
        localStorage.setItem(visitKey, now.toISOString());
      } catch {
        // Storage unavailable: the greeting still shows, it just is not remembered.
      }
    }
    setGreeting(next);
  }, [userId, name, audience]);

  if (!greeting) return null;

  const close = () => {
    try {
      sessionStorage.setItem(`lms_greeting:${userId}`, 'closed');
    } catch {
      // ignored: closing still hides it for this page
    }
    setGreeting(null);
  };

  return (
    <section className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-primary/20 bg-primary-subtle px-5 py-4 animate-in fade-in slide-in-from-top-2 duration-500">
      <div>
        <p className="font-display text-lg text-fg">{greeting.title}</p>
        <p className="mt-1 text-sm text-fg-muted">{greeting.line}</p>
      </div>
      <button type="button" onClick={close} aria-label="إغلاق الترحيب" className="grid h-8 w-8 shrink-0 place-items-center rounded-sm text-fg-subtle hover:text-fg">
        <X size={16} aria-hidden />
      </button>
    </section>
  );
}
