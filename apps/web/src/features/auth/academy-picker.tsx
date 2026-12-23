'use client';

/**
 * The account-code field of the sign-in pages: choose the academy from the list, or type its name or code and the
 * list completes it. The value is always the account code. Academies outside the public directory (OD-40) are not
 * listed; their code still works when typed in full.
 */

import React, { useEffect, useId, useRef, useState } from 'react';
import { Building2, ChevronDown } from 'lucide-react';
import { publicApi, type DirectoryAcademy } from '../../lib/public-api';
import { accountCodeProblem } from '../../lib/validation';
import { cn } from '../../lib/cn';
import { Input } from '../../components/ui/input';
import { exactAcademy, matchAcademies } from './academy-match';
import { useAcademyName } from './use-academy-name';

const PAGE = 50;

interface Props {
  value: string;
  onChange: (code: string) => void;
  error?: string;
}

export function AcademyPicker({ value, onChange, error }: Props) {
  const listId = useId();
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  /** What is being typed; null = show the chosen academy. */
  const [text, setText] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const [items, setItems] = useState<DirectoryAcademy[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  /** The first page holds every listed academy, so typing filters it without another request. */
  const [complete, setComplete] = useState(false);

  const search = complete ? '' : (text ?? '').trim();
  useEffect(() => {
    if (!open || complete) return;
    let cancelled = false;
    const timer = window.setTimeout(
      () => {
        setStatus('loading');
        publicApi
          .getDirectoryAcademies({ search: search || undefined, per_page: PAGE })
          .then(({ academies, pagination }) => {
            if (cancelled) return;
            // Keep earlier results: they still name the chosen academy.
            setItems((prev) => [...academies, ...prev.filter((p) => !academies.some((a) => a.slug === p.slug))]);
            setComplete(!search && pagination.total <= academies.length);
            setStatus('ready');
          })
          .catch(() => !cancelled && setStatus('error'));
      },
      search ? 300 : 0,
    );
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, complete, search]);

  const listedName = items.find((a) => a.slug === value)?.name;
  const fetchedName = useAcademyName(text === null && !listedName ? value : '');
  const shown = text ?? listedName ?? fetchedName ?? value;
  const matches = matchAcademies(items, text ?? '');

  useEffect(() => {
    listRef.current?.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const pick = (slug: string) => {
    onChange(slug);
    setText(null);
    setOpen(false);
    setActive(-1);
  };

  const type = (next: string) => {
    setText(next);
    setOpen(true);
    setActive(next.trim() ? 0 : -1);
    onChange(exactAcademy(items, next) ?? next.trim());
  };

  const leave = () => {
    // A name typed in part is completed when only one academy fits; a code is left exactly as typed.
    if (text?.trim() && matches.length === 1 && accountCodeProblem(text)) onChange(matches[0].slug);
    setText(null);
    setOpen(false);
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      else if (matches.length > 0) {
        setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % matches.length : (i <= 0 ? matches.length : i) - 1));
      }
    } else if (e.key === 'Enter' && open && matches[active]) {
      e.preventDefault();
      pick(matches[active].slug);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  };

  return (
    <div className="relative">
      <Input
        label="المؤسسة أو رمز الحساب"
        value={shown}
        error={error}
        onChange={(e) => type(e.target.value)}
        onFocus={(e) => {
          e.target.select();
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onBlur={leave}
        onKeyDown={onKeyDown}
        placeholder="اختار من القائمة أو اكتب الاسم"
        helperText="ما لقيتها في القائمة؟ اكتب رمز الحساب اللي عطتك إياه الإدارة."
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
        inputSize="lg"
        iconPrefix={<Building2 size={18} strokeWidth={1.75} aria-hidden />}
        iconSuffix={<ChevronDown size={18} aria-hidden className={cn('pointer-events-none me-2 transition-transform', open && 'rotate-180')} />}
      />
      {open && (
        <div
          // Keeps the focus in the field, so a click on the list is not a blur first.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute inset-x-0 top-[calc(1.75rem+var(--control-h-lg)+0.375rem)] z-30 overflow-hidden rounded-md border border-border bg-surface-raised p-1 text-sm shadow-lg"
        >
          <ul ref={listRef} id={listId} role="listbox" aria-label="المؤسسات" className="max-h-64 space-y-0.5 overflow-y-auto">
            {matches.map((a, i) => (
              <li
                key={a.slug}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={a.slug === value}
                data-active={i === active || undefined}
                onClick={() => pick(a.slug)}
                onMouseMove={() => setActive(i)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-3 rounded-sm px-3 py-2.5',
                  i === active && 'bg-surface-muted',
                  a.slug === value && 'bg-primary-subtle font-semibold text-primary-subtle-fg',
                )}
              >
                <span className="min-w-0 truncate">{a.name}</span>
                <span className="ltr-isolate shrink-0 text-xs text-fg-muted">{a.slug}</span>
              </li>
            ))}
          </ul>
          {matches.length === 0 && (
            <p role="status" className="px-3 py-3 text-center text-fg-muted">
              {status === 'error'
                ? 'ما قدرنا نحمّل القائمة. اكتب رمز الحساب كامل.'
                : status === 'ready'
                  ? 'مو موجودة في القائمة. اكتب رمز الحساب كامل.'
                  : 'جارٍ تحميل القائمة…'}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
