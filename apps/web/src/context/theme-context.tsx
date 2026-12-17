'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import { spreadFrom, type WaveOrigin } from '../lib/theme/theme-wave';

export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  resolvedTheme: ResolvedTheme;
  /** `origin` (viewport pixels) makes the new theme spread from that point as a wave. */
  setTheme: (theme: Theme, origin?: WaveOrigin) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = 'lms_theme';

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<Theme>('system');
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>('light');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // Read saved theme from localStorage
    let saved: Theme | null = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY) as Theme | null;
    } catch {
      saved = null;
    }
    if (saved && (saved === 'light' || saved === 'dark' || saved === 'system')) {
      setThemeState(saved);
    }
    // The landing editor's preview frame forces a scheme via ?theme= (never stored).
    const framed = framedTheme();
    if (framed) setThemeState(framed);
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const computeResolvedTheme = (currentTheme: Theme): ResolvedTheme => {
      if (currentTheme === 'system') {
        return mediaQuery.matches ? 'dark' : 'light';
      }
      return currentTheme;
    };

    const resolved = computeResolvedTheme(theme);
    setResolvedTheme(resolved);

    // Apply to DOM
    if (resolved === 'dark') {
      document.documentElement.setAttribute('data-theme', 'dark');
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.setAttribute('data-theme', 'light');
      document.documentElement.classList.remove('dark');
    }

    const handler = () => {
      if (theme === 'system') {
        const sysResolved = mediaQuery.matches ? 'dark' : 'light';
        setResolvedTheme(sysResolved);
        if (sysResolved === 'dark') {
          document.documentElement.setAttribute('data-theme', 'dark');
          document.documentElement.classList.add('dark');
        } else {
          document.documentElement.setAttribute('data-theme', 'light');
          document.documentElement.classList.remove('dark');
        }
      }
    };

    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, [theme, mounted]);

  const setTheme = useCallback((newTheme: Theme, origin?: WaveOrigin) => {
    // One GPU cross-fade of the whole page (View Transitions) instead of transitioning colours on
    // every element: the old `* { transition }` approach repainted hundreds of glass layers and lagged.
    // The attribute is applied synchronously inside the transition so the snapshot is the new theme.
    const root = document.documentElement;
    const resolved: ResolvedTheme =
      newTheme === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : newTheme;
    const apply = () => {
      root.setAttribute('data-theme', resolved);
      root.classList.toggle('dark', resolved === 'dark');
      // React state must change here too: updating it earlier lets the effect above repaint the page
      // before the browser has captured the old theme, and the transition has nothing to reveal.
      flushSync(() => setThemeState(newTheme));
    };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { ready: Promise<void>; finished: Promise<void> };
    };
    if (!reduced && typeof doc.startViewTransition === 'function') {
      if (origin) root.classList.add('theme-wave');
      try {
        const transition = doc.startViewTransition(apply);
        if (origin) {
          // A skipped transition (hidden tab, rapid clicks) rejects `ready`; the theme is applied anyway.
          transition.ready.then(
            () => spreadFrom(root, origin),
            () => {},
          );
          const done = () => root.classList.remove('theme-wave');
          transition.finished.then(done, done);
        }
      } catch {
        root.classList.remove('theme-wave');
        apply();
      }
    } else {
      apply();
    }
    try {
      localStorage.setItem(STORAGE_KEY, newTheme);
    } catch {
      // Storage unavailable (private mode): the choice still applies for this session.
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const nextTheme: Theme = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
  }, [resolvedTheme, setTheme]);

  // Stable value: consumers re-render only when the theme actually changes (PERF-06).
  const value = useMemo(() => ({ theme, resolvedTheme, setTheme, toggleTheme }), [theme, resolvedTheme, setTheme, toggleTheme]);

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  );
}

/** `?theme=light|dark` applies only inside an iframe (the landing editor preview). */
function framedTheme(): ResolvedTheme | null {
  try {
    if (window.self === window.top) return null;
    const t = new URLSearchParams(window.location.search).get('theme');
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return null;
  }
}

export function useTheme(): ThemeContextType {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}

