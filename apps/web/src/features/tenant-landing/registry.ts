/**
 * TL-3 (ADR-007): Template registry — the declarative manifest of each template.
 *
 * Each template owns its Header and home Hero; they are loaded per template (one chunk each) by
 * `template-components.tsx` so a visitor downloads only the active template (PERF-11). Cards,
 * section titles and content panels are re-styled per template through `templates.css`
 * (scoped by [data-template]).
 */
import { oasisManifest }   from './templates/oasis/manifest';
import { beaconManifest }  from './templates/beacon/manifest';
import { breezeManifest }  from './templates/breeze/manifest';
import { atlasManifest }   from './templates/atlas/manifest';
import { horizonManifest } from './templates/horizon/manifest';
import type { TemplateManifest, TemplateId } from './templates/types';

export const DEFAULT_TEMPLATE: TemplateId = 'oasis';

const MANIFESTS: Record<TemplateId, TemplateManifest> = {
  oasis:   oasisManifest,
  beacon:  beaconManifest,
  breeze:  breezeManifest,
  atlas:   atlasManifest,
  horizon: horizonManifest,
};

/** Returns all manifests (for the editor template picker). */
export function getAllManifests(): TemplateManifest[] {
  return (Object.keys(MANIFESTS) as TemplateId[]).map((k) => MANIFESTS[k]);
}
