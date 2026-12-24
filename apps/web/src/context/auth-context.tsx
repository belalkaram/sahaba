'use client';

/**
 * R1B — Auth Context
 * Consumes the canonical /auth/me contract (AuthSession) from AuthPayloadBuilder.
 * - Fetches full AuthSession on mount if a stored token exists.
 * - Exposes user (with profiles), experience, permissions, tenant, support_session directly.
 * - On 401 response: clears token + session, redirects to /login.
 * - No resolveRole() — experience is computed by the backend.
 */

import React, {
  createContext,
  useContext,
  useRef,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from 'react';
import { useRouter } from 'next/navigation';
import type {
  AuthSession,
  AuthUserWithProfiles,
  Experience,
  PermissionsMap,
  AuthTenant,
  SupportSession,
  UserRole,
} from '../types/auth';
import { apiClient, ApiError } from '../lib/api-client';
import { tokenStore } from '../lib/token-store';
import { exchangeSupportCode, fetchAuthSession, login as apiLogin, loginAsParent, loginWithCoupon, logout as apiLogout } from '../lib/auth-api';
import { getDeviceIdentity } from '../lib/device-identity';
import { getErrorMessage } from '../lib/error-message';

export type { UserRole };

// ---------------------------------------------------------------------------
// Context shape
// ---------------------------------------------------------------------------

export interface AuthContextType {
  /** Full canonical session from /auth/me */
  session: AuthSession | null;
  /** Shortcut — session.user augmented with profiles for backward-compatibility */
  user: AuthUserWithProfiles | null;
  /** Shortcut — session.experience */
  experience: Experience | null;
  /** Shortcut — session.permissions */
  permissions: PermissionsMap;
  /** Shortcut — session.tenant */
  tenant: AuthTenant | null;
  /** Shortcut — session.support_session */
  supportSession: SupportSession | null;
  /** True when a valid session is loaded */
  isAuthenticated: boolean;
  /** True while the initial session restore or login/logout is in-flight */
  isLoading: boolean;
  /** Last error message, if any */
  error: string | null;
  /** A token exists but the session could not be loaded (network, rate limit, server error). */
  sessionUnavailable: boolean;
  retrySession: () => void;

  login: (email: string, password: string, tenantSlug: string) => Promise<void>;
  supportLogin: (supportCode: string, tenantSlug: string) => Promise<void>;
  couponLogin: (couponCode: string, secret: string, tenantSlug: string) => Promise<void>;
  parentLogin: (parentPhone: string, childIdentifier: string, tenantSlug: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/** Shared empty map: a fresh `{}` per render would change the value's identity. */
const NO_PERMISSIONS: PermissionsMap = {};

// ---------------------------------------------------------------------------
// Provider
// ---------------------------------------------------------------------------

/** Landing page per experience (OD-19: tenant admins have their own dashboard). */
export function homePathFor(experience: Experience | null | undefined): string {
  switch (experience) {
    case 'admin':
      return '/admin';
    case 'staff':
      return '/teacher/dashboard';
    case 'parent':
      return '/parent/dashboard';
    default:
      return '/student/dashboard';
  }
}

/** Where a signed-out visitor of this page signs in: parents have their own portal (ADR-013). */
function signInPath(): string {
  return /^\/parent(\/|$)/.test(window.location.pathname) ? '/parent-login' : '/login';
}

/** Paths each experience may be sent back to after signing in (the proxy adds `?redirect=` on a protected page). */
const REDIRECT_PREFIXES: Record<string, string[]> = {
  admin: ['/admin'],
  staff: ['/teacher', '/staff'],
  parent: ['/parent'],
  student: ['/student', '/exam'],
};

/**
 * Where to go after signing in: the page the proxy sent the user away from, when it is a same-site path the
 * signed-in experience may open; otherwise the experience's home. Never an absolute or protocol-relative URL.
 */
export function postLoginPath(experience: Experience | null | undefined): string {
  const home = homePathFor(experience);
  if (typeof window === 'undefined') return home;
  const target = new URLSearchParams(window.location.search).get('redirect');
  if (!target || !target.startsWith('/') || target.startsWith('//') || target.includes('\\')) return home;
  const allowed = [...(REDIRECT_PREFIXES[experience ?? 'student'] ?? REDIRECT_PREFIXES.student), '/notifications'];
  const ok = allowed.some((prefix) => target === prefix || target.startsWith(prefix + '/') || target.startsWith(prefix + '?'));
  return ok ? target : home;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionUnavailable, setSessionUnavailable] = useState(false);
  const restoreRef = useRef<(() => Promise<void>) | null>(null);
  const [error, setError] = useState<string | null>(null);

  // On 401 — clear and redirect
  const handleUnauthenticated = useCallback(() => {
    tokenStore.clearAll();
    setSession(null);
    router.push(signInPath());
  }, [router]);

  // Tell the proxy where this user's dashboard is, so `/` redirects there before the landing renders.
  useEffect(() => {
    if (session) tokenStore.setHome(homePathFor(session.experience));
  }, [session]);

  // Wire apiClient to trigger handleUnauthenticated on any 401 response
  useEffect(() => {
    apiClient.setUnauthorizedHandler(handleUnauthenticated);
  }, [handleUnauthenticated]);

  // ---------------------------------------------------------------------------
  // Mount: restore session from stored token
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const restore = async () => {
      const storedToken = tokenStore.getToken();
      const storedTenant = tokenStore.getTenant();

      if (!storedToken || !storedTenant) {
        setIsLoading(false);
        return;
      }

      try {
        setSessionUnavailable(false);
        const authSession = await fetchAuthSession(storedToken, storedTenant);
        setSession(authSession);
      } catch (err) {
        // A 401, or the academy closed the parent portal (G-7): back to /login, where signing in says why.
        if (err instanceof ApiError && (err.status === 401 || (err.status === 403 && err.code === 'MODULE_DISABLED'))) {
          handleUnauthenticated();
        } else {
          // Only a 401 ends the session. A network error, 429 or 5xx is temporary: keep the
          // token so the user is not logged out, and let them retry.
          setSession(null);
          setSessionUnavailable(true);
        }
      } finally {
        setIsLoading(false);
      }
    };
    restoreRef.current = restore;

    restore();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------------------
  // Login
  // ---------------------------------------------------------------------------

  const login = useCallback(async (email: string, password: string, tenantSlug: string) => {
    setError(null);
    setIsLoading(true);
    try {
      const { token } = await apiLogin({ email, password, tenantSlug });
      const authSession = await fetchAuthSession(token, tenantSlug);
      setSession(authSession);

      // Navigate by backend-computed experience
      router.push(postLoginPath(authSession.experience));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'فشل تسجيل الدخول';
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  // ---------------------------------------------------------------------------
  // Access-code (coupon) login
  // ---------------------------------------------------------------------------

  const couponLogin = useCallback(async (couponCode: string, secret: string, tenantSlug: string) => {
    setError(null);
    setIsLoading(true);
    try {
      const device = getDeviceIdentity();
      const { token } = await loginWithCoupon({
        couponCode,
        secret,
        deviceId: device.id,
        deviceFingerprint: device.fingerprint,
        tenantSlug,
      });
      const authSession = await fetchAuthSession(token, tenantSlug);
      setSession(authSession);
      router.push(postLoginPath(authSession.experience));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'فشل تسجيل الدخول بالكود');
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  // Parent portal (ADR-013): the parent's mobile + one child's mobile or code
  const parentLogin = useCallback(async (parentPhone: string, childIdentifier: string, tenantSlug: string) => {
    setError(null);
    setIsLoading(true);
    try {
      const { token } = await loginAsParent(parentPhone, childIdentifier, tenantSlug);
      const authSession = await fetchAuthSession(token, tenantSlug);
      setSession(authSession);
      router.push(postLoginPath(authSession.experience));
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'ما قدرنا ندخّلك، جرّب مرة ثانية.'));
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  // ---------------------------------------------------------------------------
  // Support login (platform token issued via exchange code)
  // ---------------------------------------------------------------------------

  const supportLogin = useCallback(async (supportCode: string, tenantSlug: string) => {
    setError(null);
    setIsLoading(true);
    try {
      const { token } = await exchangeSupportCode(supportCode, tenantSlug);
      const authSession = await fetchAuthSession(token, tenantSlug);
      setSession(authSession);
      router.push(postLoginPath(authSession.experience));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'فشل تسجيل الدخول كدعم فني';
      setError(msg);
      tokenStore.clearAll();
    } finally {
      setIsLoading(false);
    }
  }, [router]);

  // ---------------------------------------------------------------------------
  // Logout
  // ---------------------------------------------------------------------------

  const refreshSession = useCallback(async () => {
    const storedToken = tokenStore.getToken();
    const storedTenant = tokenStore.getTenant();
    if (!storedToken || !storedTenant) return;
    try {
      const authSession = await fetchAuthSession(storedToken, storedTenant);
      setSession(authSession);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthenticated();
      }
    }
  }, [handleUnauthenticated]);

  // DAC-3: pages or permissions changed since this session was read. Reload it once per new version.
  const accessVersion = session?.access?.version;
  const askedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!accessVersion) return;
    apiClient.setAccessVersionHandler((version) => {
      if (version === accessVersion || version === askedFor.current) return;
      askedFor.current = version;
      void refreshSession();
    });
    return () => apiClient.setAccessVersionHandler(undefined);
  }, [accessVersion, refreshSession]);

  const logout = useCallback(async () => {
    setIsLoading(true);
    const target = signInPath();
    await apiLogout();
    // Full navigation, replacing the history entry: the URL resets to /login right away (no
    // "sign in required" flash on the old dashboard URL), Back cannot return to the dashboard,
    // and no in-memory state of the signed-in user survives.
    window.location.replace(target);
  }, []);

  // ---------------------------------------------------------------------------
  // Derived values
  // ---------------------------------------------------------------------------

  // Memoised so consumers that depend on `user` (or the whole value) only re-run when the session
  // or a state flag actually changes, not on every provider render (PERF-06).
  const user = useMemo<AuthUserWithProfiles | null>(
    () =>
      session
        ? {
            ...session.user,
            student: session.profiles?.student ?? null,
            staff: session.profiles?.staff ?? null,
            parent: session.profiles?.parent ?? null,
            type: session.type,
          }
        : null,
    [session],
  );

  const retrySession = useCallback(() => {
    setIsLoading(true);
    void restoreRef.current?.();
  }, []);

  const value = useMemo<AuthContextType>(
    () => ({
      session,
      user,
      experience: session?.experience ?? null,
      permissions: session?.permissions ?? NO_PERMISSIONS,
      tenant: session?.tenant ?? null,
      supportSession: session?.support_session ?? null,
      isAuthenticated: !!session,
      isLoading,
      error,
      sessionUnavailable,
      retrySession,
      login,
      supportLogin,
      couponLogin,
      parentLogin,
      logout,
      refreshSession,
    }),
    [session, user, isLoading, error, sessionUnavailable, retrySession, login, supportLogin, couponLogin, parentLogin, logout, refreshSession],
  );

  return (
    <AuthContext.Provider
      value={value}
    >
      {children}
    </AuthContext.Provider>
  );
};

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
