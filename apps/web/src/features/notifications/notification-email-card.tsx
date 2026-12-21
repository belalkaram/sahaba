'use client';

import React, { useState } from 'react';
import { Card, CardHeader } from '../../components/ui/card';
import { Input } from '../../components/ui/input';
import { Button } from '../../components/ui/button';
import { useToast } from '../../components/ui/toast';

export interface NotificationEmailCardProps {
  title: string;
  description: string;
  value: string | null;
  /** What happens while the field is empty. */
  hint: string;
  onSave: (email: string | null) => Promise<void>;
}

/** One address that hears about new sign-ups (the academy's, or the platform's). */
export function NotificationEmailCard({ title, description, value, hint, onSave }: NotificationEmailCardProps) {
  const toast = useToast();
  const [email, setEmail] = useState(value ?? '');
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(email.trim() || null);
      toast.success('انحفظ الإيميل الأساسي');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نحفظ الإيميل. تأكد إنه مكتوب صح.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader title={title} description={description} />
      <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <div className="w-full sm:max-w-md">
          <Input label="الإيميل" type="email" dir="ltr" autoComplete="email" placeholder="info@example.com" value={email} onChange={(e) => setEmail(e.target.value)} helperText={hint} />
        </div>
        <Button type="submit" isLoading={saving} disabled={email.trim() === (value ?? '')} className="sm:mt-7">
          احفظ
        </Button>
      </form>
    </Card>
  );
}
