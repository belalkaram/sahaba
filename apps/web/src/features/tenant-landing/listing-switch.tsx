'use client';

import React, { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Card } from '../../components/ui/card';
import { ErrorState } from '../../components/ui/error-state';
import { Skeleton } from '../../components/ui/skeleton';
import { Switch } from '../../components/ui/switch';
import { useToast } from '../../components/ui/toast';
import { cn } from '../../lib/cn';
import { landingApi } from './api';

/** OD-72: the academy shows or hides itself on the platform's home page. Saved at once, apart from the page's draft. */
export function ListingSwitch({ listed, pageOpen, onChange, className }: { listed: boolean; pageOpen: boolean; onChange: (listed: boolean) => void; className?: string }) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const Icon = listed ? Eye : EyeOff;

  const change = async (next: boolean) => {
    setSaving(true);
    try {
      onChange((await landingApi.setListed(next)).data.listed);
      if (next) toast.success('صفحتك صارت ظاهرة في سحابة', 'تطلع للزوار خلال ٥ دقايق.');
      else toast.success('انخفت صفحتك من سحابة', 'رابط صفحتك يشتغل عادي.');
    } catch (err) {
      toast.fromError(err, 'ما قدرنا نغيّر الظهور');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={cn('flex items-center gap-3 rounded-lg border p-4', listed ? 'border-primary/40 bg-primary-subtle' : 'border-border bg-surface-sunken', className)}>
      <Icon size={20} className={cn('shrink-0', listed ? 'text-primary' : 'text-fg-muted')} aria-hidden />
      <Switch
        id="academy-listing"
        className="flex-1"
        checked={listed}
        // A closed page can still be hidden, not shown.
        disabled={saving || (!pageOpen && !listed)}
        onChange={(next) => void change(next)}
        label="أظهر صفحتي في موقع سحابة الرئيسي"
        description={listed ? 'ظاهرة الحين: الزوار يشوفونك في الصفحة الرئيسية وفي قائمة الأكاديميات.' : 'مخفية الحين: ما يوصل لصفحتك إلا اللي معه رابطها.'}
      />
    </div>
  );
}

/** The same switch at the top of «صفحتي العامة», reading its own state. */
export function ListingCard() {
  const [state, setState] = useState<{ listed: boolean; open: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    landingApi
      .getState()
      .then(({ data }) => !cancelled && setState({ listed: data.listed, open: data.public_page.open }))
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  if (failed) return <ErrorState title="ما قدرنا نقرأ حالة الظهور" description="جرّب مرة ثانية." onRetry={() => { setFailed(false); setAttempt((n) => n + 1); }} className="min-h-[120px]" />;
  if (!state) return <Card padding="sm"><Skeleton className="h-12 w-full" /></Card>;
  return <ListingSwitch listed={state.listed} pageOpen={state.open} onChange={(listed) => setState({ ...state, listed })} />;
}
