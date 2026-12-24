'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, UserMinus, Users } from 'lucide-react';
import { ApiError } from '../../lib/api-client';
import { Card, CardHeader } from '../../components/ui/card';
import { Select } from '../../components/ui/select';
import { ConfirmDialog } from '../../components/ui/confirm-dialog';
import { buttonClasses } from '../../components/ui/button-styles';
import { assistantsApi, type AssistantEntry, type AssistantTarget } from './assistants-api';

type LoadState = 'loading' | 'ready' | 'forbidden' | 'error';

/** Readable Saudi-dialect message for a failed request: the server's field error when it gives one. */
function describeError(err: unknown, fallback: string): string {
  if (!(err instanceof ApiError)) return fallback;
  if (err.status === 403) return 'ما عندك صلاحية تدير مساعدين هنا.';
  const firstField = Object.values(err.details ?? {})[0];
  if (Array.isArray(firstField) && typeof firstField[0] === 'string') return firstField[0];
  return err.message || fallback;
}

interface AssistantsPanelProps {
  target: AssistantTarget;
  resourceId: string;
}

/**
 * AUD-9: the teacher adds and removes their assistants on a class or a course.
 * An assigned assistant then sees it and (for a class) records and corrects attendance; the teacher sees all of it.
 */
export function AssistantsPanel({ target, resourceId }: AssistantsPanelProps) {
  const noun = target === 'classes' ? 'المجموعة' : 'المادة';
  const toNoun = target === 'classes' ? 'للمجموعة' : 'للمادة';
  const [state, setState] = useState<LoadState>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [assistants, setAssistants] = useState<AssistantEntry[]>([]);
  const [candidates, setCandidates] = useState<AssistantEntry[]>([]);
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // `toRemove` stays set while the dialog fades out, so its text does not blank; `confirmOpen` drives the dialog.
  const [toRemove, setToRemove] = useState<AssistantEntry | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  /** Fetches the listing; every state change happens after the request settles. */
  const load = useCallback(
    () =>
      assistantsApi.list(target, resourceId).then(
        (data) => {
          setAssistants(data.assistants);
          setCandidates(data.candidates);
          setLoadError(null);
          setState('ready');
        },
        (err: unknown) => {
          if (err instanceof ApiError && err.status === 403) {
            setState('forbidden');
            return;
          }
          setLoadError(describeError(err, 'ما قدرنا نحمّل المساعدين.'));
          setState('error');
        },
      ),
    [target, resourceId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const retry = () => {
    setState('loading');
    void load();
  };

  const handleAdd = async () => {
    if (!selected) return;
    setBusy(true);
    setActionError(null);
    try {
      await assistantsApi.assign(target, resourceId, selected);
      setSelected('');
      await load();
    } catch (err: unknown) {
      setActionError(describeError(err, 'ما قدرنا نضيف المساعد. جرّب مرة ثانية.'));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (!toRemove) return;
    setBusy(true);
    setActionError(null);
    try {
      await assistantsApi.remove(target, resourceId, toRemove.staff_id);
      setConfirmOpen(false);
      await load();
    } catch (err: unknown) {
      setConfirmOpen(false);
      setActionError(describeError(err, 'ما قدرنا نشيل المساعد. جرّب مرة ثانية.'));
    } finally {
      setBusy(false);
    }
  };

  // Only the class/course owner (or an admin) manages assistants; others don't see the panel.
  if (state === 'forbidden') return null;

  return (
    <Card data-testid="assistants-panel">
      <CardHeader
        icon={<Users size={18} aria-hidden />}
        title="المساعدين"
        description={`المساعد اللي تضيفه يشوف ${noun}${target === 'classes' ? ' ويرصد الحضور ويعدّله' : ''}، وكل اللي يسويه يوصلك.`}
      />

      {state === 'loading' && <p className="text-sm text-fg-muted">جاري تحميل المساعدين…</p>}

      {state === 'error' && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-danger/20 bg-danger-subtle/10 p-3 text-sm text-danger" role="alert">
          <span>{loadError}</span>
          <button type="button" onClick={retry} className={buttonClasses('secondary', 'sm')}>
            جرّب مرة ثانية
          </button>
        </div>
      )}

      {state === 'ready' && (
        <div className="space-y-4">
          {assistants.length === 0 ? (
            <p className="text-sm text-fg-muted">ما فيه مساعدين مضافين على {noun} للحين.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {assistants.map((a) => (
                <li key={a.staff_id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-fg">{a.name}</p>
                    {a.email && <p className="truncate text-xs text-fg-muted" dir="ltr">{a.email}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setToRemove(a);
                      setConfirmOpen(true);
                    }}
                    disabled={busy}
                    className={buttonClasses('ghost', 'sm') + ' text-danger'}
                  >
                    <UserMinus size={15} aria-hidden /> شيله
                  </button>
                </li>
              ))}
            </ul>
          )}

          {candidates.length === 0 ? (
            <p className="text-xs text-fg-muted">ما فيه مساعدين ثانيين متاحين. الإدارة تضيف حسابات المساعدين من صفحة الموظفين.</p>
          ) : (
            <div className="flex flex-wrap items-end gap-2">
              <Select
                className="min-w-[220px] flex-1"
                label="أضف مساعد"
                placeholder="اختر المساعد"
                value={selected}
                onValueChange={setSelected}
                options={candidates.map((c) => ({ value: c.staff_id, label: c.email ? `${c.name} (${c.email})` : c.name }))}
                disabled={busy}
              />
              <button type="button" onClick={handleAdd} disabled={!selected || busy} className={buttonClasses('primary', 'md')}>
                <UserPlus size={16} aria-hidden /> {busy ? 'جاري الإضافة…' : 'أضف'}
              </button>
            </div>
          )}

          {actionError && (
            <p className="text-sm text-danger" role="alert">
              {actionError}
            </p>
          )}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={handleRemove}
        title="تشيل المساعد؟"
        description={toRemove ? `${toRemove.name} ما راح يقدر يوصل ${toNoun} بعد ما تشيله.` : ''}
        confirmText="إيه، شيله"
        cancelText="لا، خلّه"
        isLoading={busy}
      />
    </Card>
  );
}
