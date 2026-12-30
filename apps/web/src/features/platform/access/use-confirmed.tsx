'use client';

import React, { useCallback, useRef, useState } from 'react';
import { Button } from '../../../components/ui/button';
import { Input } from '../../../components/ui/input';
import { Modal } from '../../../components/ui/modal';
import { ApiError } from '../../../lib/api-client';
import { getErrorMessage } from '../../../lib/error-message';
import { accessPolicyApi } from './api';

/** Refused by the person who was asked for the password. */
export class ConfirmationCancelled extends Error {}

/**
 * Saving access rules needs the password typed in the last minutes. The server says when; this asks for it, then sends
 * the same request again, so nothing the admin wrote is lost.
 */
export function useConfirmed(why = 'هذا التغيير يأثر على مؤسسات كثيرة، فنحتاج كلمة مرورك مرة ثانية.') {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const waiting = useRef<{ resolve: () => void; reject: (e: Error) => void } | null>(null);

  const run = useCallback(async <T,>(request: () => Promise<T>): Promise<T> => {
    try {
      return await request();
    } catch (err) {
      if (!(err instanceof ApiError) || err.code !== 'CONFIRMATION_REQUIRED') throw err;
      await new Promise<void>((resolve, reject) => {
        waiting.current = { resolve, reject };
        setPassword('');
        setError(null);
        setOpen(true);
      });
      return request();
    }
  }, []);

  const close = () => {
    setOpen(false);
    setPassword('');
    waiting.current?.reject(new ConfirmationCancelled());
    waiting.current = null;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    // The form is drawn over the review's form; its submit must not reach that one.
    e.stopPropagation();
    setBusy(true);
    setError(null);
    try {
      await accessPolicyApi.confirm(password);
      setOpen(false);
      setPassword('');
      waiting.current?.resolve();
      waiting.current = null;
    } catch (err) {
      setError(getErrorMessage(err, 'ما قدرنا نتأكد من كلمة المرور'));
    } finally {
      setBusy(false);
    }
  };

  const dialog = (
    <Modal isOpen={open} onClose={close} size="sm" title="تأكيد إنك أنت" subtitle={why}>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <Input label="كلمة المرور" type="password" autoComplete="current-password" autoFocus value={password} error={error ?? undefined} onChange={(e) => setPassword(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={close}>إلغاء</Button>
          <Button type="submit" isLoading={busy} disabled={!password}>أكّد وكمّل</Button>
        </div>
      </form>
    </Modal>
  );

  return { run, dialog };
}
