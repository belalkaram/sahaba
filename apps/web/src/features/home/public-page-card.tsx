'use client';

import { useCallback, useEffect, useState } from 'react';
import { ChevronDown, Copy, ExternalLink, Globe, MessageCircle, Pencil } from 'lucide-react';
import { PageLink } from '../../components/guards/PageLink';
import { Button } from '../../components/ui/button';
import { buttonClasses } from '../../components/ui/button-styles';
import { Card } from '../../components/ui/card';
import { ErrorState } from '../../components/ui/error-state';
import { Modal } from '../../components/ui/modal';
import { useToast } from '../../components/ui/toast';
import { useAuth } from '../../context/auth-context';
import { useOpenPage } from '../../hooks/use-page-access';
import { formatDate } from '../../lib/format';
import { landingApi, type LandingStateResponse } from '../tenant-landing/api';
import { ListingSwitch } from '../tenant-landing/listing-switch';
import { noticeKey, publicPageUrl, readNotice, saveNotice, whatsappShareUrl, type PublicPageNotice } from './public-page';

/** «صفحتك العامة جاهزة»: the link of the public page, on the home of whoever may edit it (`admin.landing`). */
export function PublicPageCard() {
  const { user, tenant } = useAuth();
  const canEdit = useOpenPage()('admin.landing');
  if (!canEdit || !user || !tenant) return null;
  // Keyed: another account in the same tab starts from its own saved choice.
  return <CardBody key={`${tenant.id}.${user.id}`} name={tenant.name} slug={tenant.slug} storageKey={noticeKey(tenant.id, String(user.id))} />;
}

function localStore(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function CardBody({ name, slug, storageKey }: { name: string; slug: string; storageKey: string }) {
  const [state, setState] = useState<LandingStateResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<PublicPageNotice>({ seen: true, collapsed: false });

  const load = useCallback(() => {
    setFailed(false);
    landingApi
      .getState()
      .then((res) => {
        setNotice(readNotice(localStore(), storageKey));
        setState(res.data);
      })
      .catch(() => setFailed(true));
  }, [storageKey]);
  useEffect(load, [load]);

  const change = (next: Partial<PublicPageNotice>) => {
    const merged = { ...notice, ...next };
    setNotice(merged);
    saveNotice(localStore(), storageKey, merged);
  };

  if (failed) {
    return <ErrorState title="ما قدرنا نجيب رابط صفحتك العامة" description="جرّب مرة ثانية." onRetry={load} className="min-h-[140px]" />;
  }
  if (!state) return null;

  const { open, message, until } = state.public_page;
  if (!open) {
    return (
      <Card padding="sm" className="flex items-start gap-3">
        <Globe size={20} className="mt-0.5 shrink-0 text-fg-muted" aria-hidden />
        <div>
          <h2 className="text-base font-bold text-fg">صفحتك العامة مقفلة الحين</h2>
          <p className="mt-1 text-sm text-fg-muted">
            {message || 'إدارة المنصة قفلت الصفحة، والزوار ما يقدرون يفتحونها.'}
            {until && ` ترجع في ${formatDate(until)}.`}
          </p>
        </div>
      </Card>
    );
  }

  const url = publicPageUrl(window.location.origin, slug);
  const untouched = state.version === 0;
  return (
    <>
      <Card padding="sm">
        <h2>
          <button
            type="button"
            aria-expanded={!notice.collapsed}
            onClick={() => change({ collapsed: !notice.collapsed })}
            className="flex w-full items-center gap-3 rounded-sm text-start"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-sm bg-primary-subtle text-primary"><Globe size={20} aria-hidden /></span>
            <span className="min-w-0 flex-1 text-base font-bold text-fg">صفحتك العامة جاهزة</span>
            <ChevronDown size={18} className={`shrink-0 text-fg-muted transition-transform ${notice.collapsed ? '' : 'rotate-180'}`} aria-hidden />
          </button>
        </h2>
        <ListingSwitch className="mt-3" listed={state.listed} pageOpen onChange={(listed) => setState({ ...state, listed })} />
        {!notice.collapsed && (
          <div className="mt-3 space-y-3">
            <p className="text-sm text-fg-muted">
              {untouched ? 'شغّالة بالتصميم الجاهز. تقدر تغيّر شكلها وكلامها، وترسل رابطها لأي أحد.' : 'أرسل الرابط لأي أحد يبي يتعرّف عليك ويسجّل عندك.'}
            </p>
            <LinkActions name={name} url={url} />
          </div>
        )}
      </Card>

      <Modal isOpen={!notice.seen} onClose={() => change({ seen: true })} title="صفحتك العامة جاهزة" subtitle="هذي صفحتك اللي يشوفها الزوار." size="sm">
        <div className="space-y-4">
          <p className="text-sm text-fg-muted">انشر الرابط في حساباتك، ومنه يتعرّف الناس عليك ويسجّلون. تلقاه دايماً هنا في صفحتك الرئيسية.</p>
          <LinkActions name={name} url={url} />
          <Button variant="ghost" className="w-full" onClick={() => change({ seen: true })}>فهمت</Button>
        </div>
      </Modal>
    </>
  );
}

function LinkActions({ name, url }: { name: string; url: string }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success('انتسخ الرابط');
    } catch {
      toast.danger('ما قدرنا ننسخ الرابط. انسخه بيدك.');
    }
  };
  return (
    <>
      <p dir="ltr" className="select-all break-all rounded-md border border-border bg-surface-sunken p-3 text-start text-sm font-semibold text-fg">{url}</p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <a href={url} target="_blank" rel="noopener" className={buttonClasses('primary', 'sm')}><ExternalLink size={14} aria-hidden /> افتحها</a>
        <Button size="sm" variant="secondary" onClick={() => void copy()}><Copy size={14} aria-hidden /> انسخ الرابط</Button>
        <a href={whatsappShareUrl(name, url)} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}><MessageCircle size={14} aria-hidden /> أرسلها واتساب</a>
        <PageLink page="admin.landing" href="/admin/landing" className={buttonClasses('secondary', 'sm')}><Pencil size={14} aria-hidden /> عدّلها</PageLink>
      </div>
    </>
  );
}
