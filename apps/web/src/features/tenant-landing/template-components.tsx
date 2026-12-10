'use client';

/**
 * PERF-11 (ADR-007): the Header and Hero of each template, one lazily loaded chunk per template.
 *
 * Every academy uses one template, so a visitor downloads only that template's Header (layout)
 * and Hero (home page). The active one is still server-rendered (next/dynamic keeps SSR on), so the
 * first HTML is complete and no layout shift happens on hydration. In the editor's draft preview a
 * different template's chunk is fetched on demand when the preview swaps the template.
 *
 * Adding a template: add its manifest in registry.ts and one line in each map below.
 */
import type { ComponentType } from 'react';
import dynamic from 'next/dynamic';
import type { HeroProps } from './templates/hero-parts';
import type { TemplateId } from './templates/types';
import { DEFAULT_TEMPLATE } from './registry';

/** Sticky navigation header rendered by the layout (outside page content). */
const HEADERS: Record<TemplateId, ComponentType> = {
  oasis: dynamic(() => import('./templates/oasis/header').then((m) => m.OasisHeader)),
  beacon: dynamic(() => import('./templates/beacon/header').then((m) => m.BeaconHeader)),
  breeze: dynamic(() => import('./templates/breeze/header').then((m) => m.BreezeHeader)),
  atlas: dynamic(() => import('./templates/atlas/header').then((m) => m.AtlasHeader)),
  horizon: dynamic(() => import('./templates/horizon/header').then((m) => m.HorizonHeader)),
};

/** Home-page hero. The rest of the page is styled per template by templates.css. */
const HEROES: Record<TemplateId, ComponentType<HeroProps>> = {
  oasis: dynamic(() => import('./templates/oasis/hero').then((m) => m.OasisHero)),
  beacon: dynamic(() => import('./templates/beacon/hero').then((m) => m.BeaconHero)),
  breeze: dynamic(() => import('./templates/breeze/hero').then((m) => m.BreezeHero)),
  atlas: dynamic(() => import('./templates/atlas/hero').then((m) => m.AtlasHero)),
  horizon: dynamic(() => import('./templates/horizon/hero').then((m) => m.HorizonHero)),
};

/** Unknown IDs fall back to the default template, as before. */
function resolve(id: string | null | undefined): TemplateId {
  return id && Object.hasOwn(HEADERS, id) ? (id as TemplateId) : DEFAULT_TEMPLATE;
}

export function TemplateHeader({ templateId }: { templateId: string | null | undefined }) {
  const Header = HEADERS[resolve(templateId)];
  return <Header />;
}

export function TemplateHero({ templateId, ...props }: HeroProps & { templateId: string | null | undefined }) {
  const Hero = HEROES[resolve(templateId)];
  return <Hero {...props} />;
}
