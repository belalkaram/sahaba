import React from 'react';
import { Phone } from 'lucide-react';
import type { FollowUpPerson } from '../../lib/follow-up-api';
import { relationLabel } from '../../lib/user-links';

/** Each parent with a tap-to-call number; says so plainly when there is nobody to call. */
export function ParentContacts({ parents }: { parents: FollowUpPerson['parents'] }) {
  if (parents.length === 0) return <p className="text-sm text-warning">ما فيه ولي أمر مربوط بهذا الطالب.</p>;

  return (
    <ul className="space-y-1.5">
      {parents.map((p, i) => (
        <li key={`${p.phone}-${i}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-fg">
            {relationLabel(p.relation)}: <b>{p.name ?? '—'}</b>
          </span>
          {p.phone ? (
            <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline">
              <Phone size={14} aria-hidden />
              <span className="ltr-isolate">{p.phone}</span>
            </a>
          ) : (
            <span className="text-fg-muted">بدون جوال</span>
          )}
        </li>
      ))}
    </ul>
  );
}
