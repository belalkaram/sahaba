'use client';

import React, { useState } from 'react';
import { AlertTriangle, Ban } from 'lucide-react';
import { Button } from '../../../components/ui/button';
import { Modal } from '../../../components/ui/modal';
import { Textarea } from '../../../components/ui/textarea';
import { formatNumber } from '../../../lib/format';
import type { AffectedPage, Impact, Registry } from './api';

const AUDIENCE: [keyof Impact['audience'], string][] = [
  ['tenants', 'مؤسسة'],
  ['students', 'طالب'],
  ['staff', 'موظف'],
  ['parents', 'ولي أمر'],
  ['open_attempts', 'اختبار شغّال الآن'],
  ['open_instalments', 'قسط مفتوح'],
];

export interface ImpactReviewProps {
  impact: Impact | null;
  title: string;
  registry: Registry;
  busy: boolean;
  onClose: () => void;
  onApply: (reason: string) => void;
}

/** What will happen, before it happens: pages that close with it, who is affected, and what refuses the change. */
export function ImpactReview({ impact, title, registry, busy, onClose, onApply }: ImpactReviewProps) {
  const [reason, setReason] = useState('');
  if (!impact) return null;

  const moduleLabel = (key: string) => registry.modules.find((m) => m.key === key)?.label ?? key;
  const permissionLabel = (name: string) => registry.permissions.find((p) => p.name === name)?.label ?? name;
  const blocked = impact.blocked.length > 0;
  const quiet = !impact.closes.length && !impact.opens.length && !impact.modules_off.length && !impact.permissions_closed.length && !impact.permissions_opened.length;

  return (
    <Modal isOpen onClose={onClose} size="lg" title="مراجعة التأثير" subtitle={title}>
      <div className="space-y-5" data-testid="impact">
        {impact.blocked.map((b) => (
          <p key={`${b.code}${b.key}`} role="alert" className="flex items-start gap-2 rounded-md bg-danger-subtle p-3 text-sm text-danger-subtle-fg">
            <Ban size={16} className="mt-0.5 shrink-0" aria-hidden /> {b.message}
          </p>
        ))}
        {impact.warnings.map((w) => (
          <p key={w} className="flex items-start gap-2 rounded-md bg-warning-subtle p-3 text-sm text-warning-subtle-fg">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {w}
          </p>
        ))}

        <section>
          <h3 className="mb-2 text-sm font-bold text-fg">مين بيتأثر</h3>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {AUDIENCE.filter(([key]) => impact.audience[key] !== null).map(([key, label]) => (
              <div key={key} className="rounded-md border border-border-subtle px-3 py-2">
                <dd className="text-lg font-bold text-fg">{formatNumber(impact.audience[key])}</dd>
                <dt className="text-xs text-fg-muted">{label}</dt>
              </div>
            ))}
          </dl>
          {impact.audience.parents === null && <p className="mt-2 text-xs text-fg-muted">الأعداد من آخر إحصاء للمنصة.</p>}
        </section>

        <PageList title="صفحات بتتقفل" pages={impact.closes} note={(p) => (p.by_label && p.by_label !== p.label ? `لأنها تحتاج «${p.by_label}»` : null)} />
        <PageList title="صفحات بتنفتح" pages={impact.opens} />
        <PageList title="صفحات بتبقى مفتوحة بس ناقصها جزء" pages={impact.weakened} note={(p) => (p.loses?.length ? `ينقصها: ${p.loses.join('، ')}` : null)} />
        <PageList title="فتحتها، لكنها للحين مقفولة لسبب ثاني" pages={impact.still_closed} note={(p) => (p.by_label && p.by_label !== p.label ? `بسبب «${p.by_label}»` : null)} />
        <Names title="خدمات بتتقفل" names={impact.modules_off.map(moduleLabel)} />
        <Names title="صلاحيات محد بيقدر يستخدمها" names={impact.permissions_closed.map(permissionLabel)} />
        <Names title="صلاحيات بترجع" names={impact.permissions_opened.map(permissionLabel)} />
        {quiet && !blocked && <p className="text-sm text-fg-muted">ما فيه صفحة بتتقفل أو تنفتح. التغيير في الأسماء أو الترتيب أو المواعيد بس.</p>}

        {!blocked && (
          <Textarea label="سبب التغيير" required value={reason} maxLength={300} placeholder="مثلاً: صيانة في صفحة الاختبارات" onChange={(e) => setReason(e.target.value)} helperText="ينسجّل في السجل مع اسمك." />
        )}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{blocked ? 'ارجع وعدّل' : 'إلغاء'}</Button>
          {!blocked && <Button isLoading={busy} disabled={reason.trim().length < 5} onClick={() => onApply(reason.trim())}>طبّق التغيير</Button>}
        </div>
      </div>
    </Modal>
  );
}

function PageList({ title, pages, note }: { title: string; pages: AffectedPage[]; note?: (page: AffectedPage) => string | null }) {
  if (pages.length === 0) return null;
  return (
    <section>
      <h3 className="mb-2 text-sm font-bold text-fg">{title} ({formatNumber(pages.length)})</h3>
      <ul className="max-h-52 space-y-1 overflow-y-auto">
        {pages.map((p) => (
          <li key={p.key} data-page={p.key} className="text-sm text-fg">
            {p.label}
            {note?.(p) && <span className="ms-2 text-xs text-fg-muted">{note(p)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Names({ title, names }: { title: string; names: string[] }) {
  if (names.length === 0) return null;
  return (
    <section>
      <h3 className="mb-1 text-sm font-bold text-fg">{title}</h3>
      <p className="text-sm text-fg-muted">{names.join('، ')}</p>
    </section>
  );
}
