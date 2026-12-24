/**
 * Which modules a tenant has, by the same rules the API enforces (Tenant::hasFeature, TenantProfile):
 * a `tenant_features` row decides; a known module without a row is on; a type may forbid a module.
 */
import type { PlatformModule } from '../../../lib/platform-api';
import type { Tenant } from '../../../types';

export type ModuleAvailability = 'open' | 'locked' | 'disallowed';

export function moduleAvailability(module: PlatformModule, tenantType: string): ModuleAvailability {
  if (module.disallowed_types.includes(tenantType)) return 'disallowed';
  return module.locked ? 'locked' : 'open';
}

/**
 * The known, allowed keys that are on, in catalog order: what the modal shows and what it sends.
 * Locked modules are always included, because the API switches off every module missing from the list.
 */
export function enabledModules(catalog: PlatformModule[], tenantType: string, wanted: string[]): string[] {
  return catalog
    .filter((m) => {
      const availability = moduleAvailability(m, tenantType);
      return availability === 'locked' || (availability === 'open' && wanted.includes(m.key));
    })
    .map((m) => m.key);
}

/** The selection the modal opens with. */
export function initialModules(catalog: PlatformModule[], tenant: Pick<Tenant, 'type' | 'features'>): string[] {
  const rows = new Map((tenant.features ?? []).map((f) => [f.feature_key, f.enabled]));
  const on = catalog.filter((m) => rows.get(m.key) ?? true).map((m) => m.key);
  return enabledModules(catalog, tenant.type, on);
}
