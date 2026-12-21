'use client';

/**
 * ADR-003 / G-11 — one phone, every academy it belongs to.
 * Sign in with a WhatsApp code, accept invitations, open a workspace (a normal tenant sign-in for that academy)
 * and see the read-only schedule across academies. Closed until the platform enables the feature.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { PublicPage } from '../../components/layout/public-chrome';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { Input } from '../../components/ui/input';
import { EmptyState } from '../../components/ui/empty-state';
import { useToast } from '../../components/ui/toast';
import { ApiError, apiClient } from '../../lib/api-client';
import { formatDateTime } from '../../lib/format';
import { tokenStore } from '../../lib/token-store';
import { publicApi } from '../../lib/public-api';
import {
  identityApi,
  identitySession,
  type IdentityLinkView,
  type IdentityPersona,
  type IdentityScheduleItem,
} from '../../lib/identity-api';
import type { Experience } from '../../types/auth';

const PERSONA: Record<IdentityPersona, string> = { staff: 'كادر', student: 'طالب', parent: 'ولي أمر' };
const HOME: Record<Experience, string> = {
  admin: '/admin',
  staff: '/teacher/dashboard',
  student: '/student/dashboard',
  parent: '/parent/dashboard',
};

type Step = 'loading' | 'closed' | 'phone' | 'code' | 'home';

export default function WorkspacesPage() {
  const toast = useToast();
  const [step, setStep] = useState<Step>('loading');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [invitations, setInvitations] = useState<IdentityLinkView[]>([]);
  const [workspaces, setWorkspaces] = useState<IdentityLinkView[]>([]);
  const [schedule, setSchedule] = useState<IdentityScheduleItem[]>([]);

  const loadHome = useCallback(async () => {
    const [inv, ws, sch] = await Promise.all([identityApi.invitations(), identityApi.workspaces(), identityApi.schedule()]);
    setInvitations(inv);
    setWorkspaces(ws);
    setSchedule(sch);
    setStep('home');
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const config = await publicApi.getConfig();
        if (cancelled) return;
        if (!config.identity_enabled) return setStep('closed');
        if (identitySession.get()) {
          try {
            await loadHome();
            return;
          } catch {
            identitySession.clear(); // expired session: start again
          }
        }
        if (!cancelled) setStep('phone');
      } catch {
        if (!cancelled) setStep('closed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadHome]);

  const run = async (fn: () => Promise<void>, failure: string) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.danger(failure, err instanceof ApiError ? err.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const sendCode = () =>
    run(async () => {
      await identityApi.requestOtp(phone.trim());
      setStep('code');
    }, 'ما قدرنا نبعت الكود');

  const verify = () =>
    run(async () => {
      await identityApi.verifyOtp(phone.trim(), code.trim());
      await loadHome();
    }, 'الكود غير صحيح');

  const decide = (id: string, accept: boolean) =>
    run(async () => {
      await (accept ? identityApi.accept(id) : identityApi.decline(id));
      await loadHome();
    }, 'ما قدرنا نحفظ القرار');

  const open = (id: string) =>
    run(async () => {
      const opened = await identityApi.openWorkspace(id);
      tokenStore.setToken(opened.token);
      tokenStore.setTenant(opened.tenant_slug);
      apiClient.setToken(opened.token);
      apiClient.setTenant(opened.tenant_slug);
      // A full load so the auth context restores the session for the chosen academy.
      window.location.assign(HOME[opened.experience] ?? '/');
    }, 'ما قدرنا نفتح المؤسسة');

  const signOut = () =>
    run(async () => {
      await identityApi.logout();
      setStep('phone');
      setCode('');
    }, 'ما قدرنا نخرجك');

  return (
    <PublicPage>
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-12">
        <h1 className="text-2xl font-bold text-fg">مؤسساتي</h1>

        {step === 'loading' && <div className="h-32 animate-pulse rounded-xl bg-surface-muted" aria-busy="true" />}

        {step === 'closed' && (
          <EmptyState title="الخدمة مو متاحة الحين" description="الدخول برقم الجوال لكل مؤسساتك للحين ما تفعّل. ادخل من صفحة تسجيل الدخول العادية." />
        )}

        {step === 'phone' && (
          <form
            className="space-y-4 rounded-2xl border border-border bg-surface p-6"
            onSubmit={(e) => {
              e.preventDefault();
              void sendCode();
            }}
          >
            <p className="text-sm text-fg-muted">اكتب رقم جوالك وبنرسل لك رمز على الواتساب.</p>
            <Input label="رقم الجوال" dir="ltr" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="05xxxxxxxx" required />
            <Button type="submit" isLoading={busy} disabled={!phone.trim()}>
              أرسل الرمز
            </Button>
          </form>
        )}

        {step === 'code' && (
          <form
            className="space-y-4 rounded-2xl border border-border bg-surface p-6"
            onSubmit={(e) => {
              e.preventDefault();
              void verify();
            }}
          >
            <p className="text-sm text-fg-muted">
              أرسلنا رمز على واتساب <span dir="ltr">{phone}</span>.
            </p>
            <Input label="الكود" dir="ltr" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} required />
            <div className="flex gap-2">
              <Button type="submit" isLoading={busy} disabled={code.trim().length < 4}>
                تأكيد
              </Button>
              <Button type="button" variant="ghost" onClick={() => setStep('phone')} disabled={busy}>
                رقم ثاني
              </Button>
            </div>
          </form>
        )}

        {step === 'home' && (
          <div className="space-y-8">
            {invitations.length > 0 && (
              <section className="space-y-3" aria-labelledby="inv-h">
                <h2 id="inv-h" className="text-lg font-bold text-fg">دعوات بانتظارك</h2>
                <ul className="space-y-2">
                  {invitations.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
                      <div>
                        <p className="font-semibold text-fg">{i.tenant?.name}</p>
                        <p className="text-xs text-fg-muted">{PERSONA[i.persona]} · {i.user_name}</p>
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="ghost" onClick={() => void decide(i.id, false)} disabled={busy}>رفض</Button>
                        <Button size="sm" onClick={() => void decide(i.id, true)} disabled={busy}>قبول</Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="space-y-3" aria-labelledby="ws-h">
              <h2 id="ws-h" className="text-lg font-bold text-fg">مؤسساتك</h2>
              {workspaces.length === 0 ? (
                <EmptyState title="ما فيه مؤسسات مربوطة" description="لما مؤسسة ترسل لك دعوة وتقبلها، بتطلع هنا." />
              ) : (
                <ul className="space-y-2">
                  {workspaces.map((w) => (
                    <li key={w.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-4">
                      <div>
                        <p className="font-semibold text-fg">{w.tenant?.name}</p>
                        <Badge variant="info">{PERSONA[w.persona]}</Badge>
                      </div>
                      <Button size="sm" onClick={() => void open(w.id)} disabled={busy}>دخول</Button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {schedule.length > 0 && (
              <section className="space-y-3" aria-labelledby="sch-h">
                <h2 id="sch-h" className="text-lg font-bold text-fg">جدولي الموحّد (للعرض فقط)</h2>
                <ul className="space-y-2">
                  {schedule.map((s) => (
                    <li key={`${s.tenant.id}-${s.id}`} className="rounded-xl border border-border bg-surface p-4 text-sm">
                      <p className="font-semibold text-fg">{s.title}</p>
                      <p className="text-fg-muted">{s.tenant.name}{s.class_name ? ` · ${s.class_name}` : ''} · {formatDateTime(s.starts_at)}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <Button variant="ghost" onClick={() => void signOut()} disabled={busy}>خروج</Button>
          </div>
        )}
      </div>
    </PublicPage>
  );
}
