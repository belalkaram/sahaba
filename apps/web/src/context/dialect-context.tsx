'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { apiClient } from '../lib/api-client';
import { saToEg, type Dialect } from '../lib/dialect';

interface DialectContextValue {
  dialect: Dialect;
  isEgyptian: boolean;
  setDialect: (next: Dialect) => void;
  t: (sa: string, eg?: string) => string;
}

const DialectContext = createContext<DialectContextValue>({
  dialect: 'sa',
  isEgyptian: false,
  setDialect: () => {},
  t: (sa) => sa,
});

const SKIP_TAGS = new Set(['CODE', 'PRE', 'SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'NOSCRIPT']);

function shouldSkipElement(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.classList?.contains('ltr-isolate') || cur.getAttribute('data-no-dialect') === 'true') {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function readCookieDialect(): Dialect | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)lms_dialect=(eg|sa)\b/);
  return (match?.[1] as Dialect | undefined) ?? null;
}

function readQueryDialect(): Dialect | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('dialect');
  return param === 'eg' || param === 'sa' ? param : null;
}

export function DialectProvider({ children }: { children: React.ReactNode }) {
  const [dialect, setDialectState] = useState<Dialect>(() => readQueryDialect() ?? readCookieDialect() ?? 'sa');

  const setDialect = (next: Dialect) => {
    setDialectState(next);
    if (typeof document !== 'undefined') {
      document.cookie = `lms_dialect=${next}; path=/; max-age=86400; SameSite=Lax`;
      document.documentElement.dataset.dialect = next;
    }
  };

  useEffect(() => {
    const queryOverride = readQueryDialect();
    if (queryOverride) {
      setDialect(queryOverride);
      return;
    }

    let cancelled = false;
    apiClient
      .get<{ dialect?: Dialect }>('/public/config')
      .then((res) => {
        if (cancelled) return;
        const serverDialect = res.data?.dialect;
        if (serverDialect === 'eg' || serverDialect === 'sa') {
          setDialect(serverDialect);
        }
      })
      .catch(() => {
        // Keep current/default dialect if config endpoint is temporarily unreachable.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.dialect = dialect;
    if (dialect !== 'eg') return;

    const processedText = new WeakSet<Text>();

    const adaptTextNode = (node: Text) => {
      if (processedText.has(node)) return;
      if (shouldSkipElement(node.parentElement)) return;
      const val = node.nodeValue;
      if (!val || !val.trim()) return;
      const next = saToEg(val);
      if (next !== val) {
        node.nodeValue = next;
      }
      processedText.add(node);
    };

    const adaptElement = (root: ParentNode) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let current = walker.nextNode();
      while (current) {
        adaptTextNode(current as Text);
        current = walker.nextNode();
      }
      if (root instanceof Element) {
        for (const attr of ['placeholder', 'title', 'aria-label'] as const) {
          const v = root.getAttribute(attr);
          if (v) {
            const next = saToEg(v);
            if (next !== v) root.setAttribute(attr, next);
          }
        }
        root.querySelectorAll('[placeholder],[title],[aria-label]').forEach((el) => {
          if (shouldSkipElement(el)) return;
          for (const attr of ['placeholder', 'title', 'aria-label'] as const) {
            const v = el.getAttribute(attr);
            if (v) {
              const next = saToEg(v);
              if (next !== v) el.setAttribute(attr, next);
            }
          }
        });
      }
    };

    adaptElement(document.body);

    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
          adaptTextNode(m.target as Text);
        } else if (m.type === 'childList') {
          m.addedNodes.forEach((n) => {
            if (n.nodeType === Node.TEXT_NODE) {
              adaptTextNode(n as Text);
            } else if (n instanceof Element) {
              adaptElement(n);
            }
          });
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true, characterData: true });

    return () => {
      observer.disconnect();
    };
  }, [dialect]);

  const value = useMemo<DialectContextValue>(
    () => ({
      dialect,
      isEgyptian: dialect === 'eg',
      setDialect,
      t: (sa, eg) => (dialect === 'eg' ? (eg ?? saToEg(sa)) : sa),
    }),
    [dialect]
  );

  return <DialectContext.Provider value={value}>{children}</DialectContext.Provider>;
}

export function useDialect(): DialectContextValue {
  return useContext(DialectContext);
}
