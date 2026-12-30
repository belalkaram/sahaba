'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { AppShell } from '../../components/layout/app-shell';
import { clearPlatformToken, getPlatformToken, platformApi, type PlatformUserInfo } from '../../lib/platform-api';
import { pagesOf } from '../../lib/access';
import { usePlatformCounts } from './hooks/use-platform-counts';
import { ApiError } from '../../lib/api-client';
import { getErrorMessage } from '../../lib/error-message';
import { ErrorState } from '../../components/ui/error-state';
import { Skeleton } from '../../components/ui/skeleton';

const LOGIN_PATH = '/platform/login';
/** Every permission a console page asks for. */
const PLATFORM_PERMISSIONS = pagesOf('platform').flatMap(([, page]) => page.view ?? []);

const PlatformUserContext = createContext<PlatformUserInfo | null>(null);

function platformCan(user: PlatformUserInfo | null, permission: string): boolean {
  return !!user && (user.permissions.includes('*') || user.permissions.includes(permission));
}

/** DAC-8: buttons of the console follow the platform account's permissions; the API checks them again. */
export function usePlatformCan(permission: string): boolean {
  return platformCan(useContext(PlatformUserContext), permission);
}

/**
 * Platform console session. Platform staff are a separate identity from tenant users, so this
 * does not use the tenant auth context: the token lives in sessionStorage and is validated
 * against /platform/auth/me. The backend (platform.auth) remains the security boundary.
 */
export function PlatformSessionGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isLogin = pathname === LOGIN_PATH;
  const [user, setUser] = useState<PlatformUserInfo | null>(null);
  const [checking, setChecking] = useState(!isLogin);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (isLogin) return;
    if (!getPlatformToken()) {
      router.replace(LOGIN_PATH);
      return;
    }
    let cancelled = false;
    platformApi
      .me()
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch((err) => {
        // Only a refused token ends the session; a network cut or a busy server does not.
        if (err instanceof ApiError && err.status === 401) {
          clearPlatformToken();
          if (!cancelled) router.replace(LOGIN_PATH);
        } else if (!cancelled) {
          setFailed(getErrorMessage(err, 'جرّب مرة ثانية بعد شوي.'));
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isLogin, router, attempt]);

  const logout = useCallback(async () => {
    await platformApi.logout().catch(() => undefined);
    setUser(null);
    router.replace(LOGIN_PATH);
  }, [router]);

  const counts = usePlatformCounts({ capacity: platformCan(user, 'capacity.view'), applications: platformCan(user, 'applications.view') });
  const identity = useMemo(
    () =>
      user && {
        name: user.name || user.email,
        onLogout: logout,
        permissions: Object.fromEntries(PLATFORM_PERMISSIONS.filter((p) => platformCan(user, p)).map((p) => [p, 'tenant'])),
        access: { version: '', closed: user.closed_pages ?? {}, hidden: [], labels: {}, order: {} },
        counts,
      },
    [user, logout, counts],
  );

  if (isLogin) return <>{children}</>;

  if (failed && !user) {
    return (
      <div className="mx-auto max-w-[var(--content-max)] p-8">
        <ErrorState title="ما قدرنا نفتح لوحة المنصة" description={failed} onRetry={() => { setFailed(null); setChecking(true); setAttempt((n) => n + 1); }} />
      </div>
    );
  }

  if (checking || !user) {
    return (
      <div className="mx-auto max-w-[var(--content-max)] space-y-6 p-8" aria-busy="true" aria-label="جارٍ التحميل">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <PlatformUserContext.Provider value={user}>
      <AppShell experienceOverride="admin" area="platform" identity={identity!}>
        {children}
      </AppShell>
    </PlatformUserContext.Provider>
  );
}
