'use client';

import { useAuth } from '../context/auth-context';
import { tenantWording, type TenantWording } from '../lib/tenant-wording';

export interface TenantKind extends TenantWording {
  /** `false` for a content creator (ADR-012 §2): no parent is asked for or stored. */
  parentRequired: boolean;
}

/**
 * The signed-in tenant's wording and profile flags. One place decides «طالب» vs «مشترك» and whether
 * parents exist, so a shared page branches on this instead of re-reading `tenant.type`.
 */
export function useTenantKind(): TenantKind {
  const { tenant } = useAuth();
  const wording = tenantWording(tenant);
  return { ...wording, parentRequired: tenant?.profile?.parent_required ?? !wording.isCreator };
}
