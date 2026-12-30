'use client';

import React, { useEffect } from 'react';
import { apiClient } from '../lib/api-client';
import { createTranslator, currentDialect, type Dialect } from '../lib/dialect';

const ATTRIBUTES = ['placeholder', 'title', 'aria-label', 'alt'] as const;
/** Text the user typed or code is never rewritten. */
const SKIP_TEXT = 'script,style,noscript,textarea,code,pre,[contenteditable="true"],[data-no-dialect="true"]';

/**
 * Rewrites what is on screen into Egyptian Arabic and keeps doing so as React renders. It runs after
 * hydration on the DOM, so server rendering and static pages stay Saudi and need no per-visitor build.
 */
function translatePage(translate: (text: string) => string): () => void {
  const written = new WeakMap<Node, string>();

  const text = (node: Node) => {
    const value = node.nodeValue;
    if (!value || written.get(node) === value || node.parentElement?.closest(SKIP_TEXT)) return;
    const next = translate(value);
    if (next !== value) {
      written.set(node, next);
      node.nodeValue = next;
    }
  };

  const attributes = (el: Element) => {
    if (el.closest('[data-no-dialect="true"]')) return;
    for (const name of ATTRIBUTES) {
      const value = el.getAttribute(name);
      if (!value) continue;
      const next = translate(value);
      if (next !== value) el.setAttribute(name, next);
    }
  };

  const tree = (root: Node) => {
    if (root.nodeType === Node.TEXT_NODE) return text(root);
    if (!(root instanceof Element)) return;
    attributes(root);
    root.querySelectorAll(ATTRIBUTES.map((a) => `[${a}]`).join()).forEach(attributes);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) text(walker.currentNode);
  };

  const observer = new MutationObserver((mutations) => {
    for (const m of mutations) {
      if (m.type === 'characterData') text(m.target);
      else if (m.type === 'attributes') attributes(m.target as Element);
      else m.addedNodes.forEach(tree);
    }
  });

  tree(document.documentElement);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: [...ATTRIBUTES],
  });

  return () => observer.disconnect();
}

export function DialectProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    let stop: (() => void) | undefined;
    let cancelled = false;
    const reveal = () => document.documentElement.classList.remove('dialect-pending');

    const apply = async (dialect: Dialect) => {
      document.documentElement.dataset.dialect = dialect;
      if (dialect === 'eg') {
        const catalog = (await import('../i18n/eg.json')).default as Record<string, string>;
        if (!cancelled) stop = translatePage(createTranslator(catalog));
      }
      reveal();
    };

    const resolve = async (): Promise<Dialect> => {
      if (/(?:^|;\s*)lms_dialect=/.test(document.cookie)) return currentDialect();
      // No country header in front of the web server (local setups): ask the API.
      const res = await apiClient.get<{ dialect?: Dialect }>('/public/config');
      const dialect = res.data?.dialect === 'eg' ? 'eg' : 'sa';
      document.cookie = `lms_dialect=${dialect}; path=/; max-age=86400; SameSite=Lax`;
      return dialect;
    };

    resolve()
      .then((dialect) => (cancelled ? undefined : apply(dialect)))
      // Unreachable API or catalog: the Saudi page is still usable.
      .catch(reveal);

    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return <>{children}</>;
}
