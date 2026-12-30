'use client';

import React from 'react';
import { packageDuration } from '../../../lib/package-duration';
import Link from 'next/link';
import { Card } from '../../../components/ui/card';
import { Badge } from '../../../components/ui/badge';
import { CreditCardIcon } from '../../../components/icons';
import type { PackagesSummary } from '../api/dashboard-api';
import { UNAVAILABLE_HINT } from '../lib/summary-view';
import { currencyLabel } from '../../../lib/dialect';

/** The first active packages (the server sends at most 4). `packages` is absent when the account may not see them. */
export const ActivePackagesCard: React.FC<{ packages?: PackagesSummary; creator?: boolean }> = ({ packages, creator = false }) => (
  <Card className="p-6 bg-surface border border-border shadow-xs space-y-4">
    <div className="flex items-center justify-between border-b border-border pb-3">
      <div>
        <h3 className="text-sm font-bold text-fg flex items-center gap-2">
          <CreditCardIcon size={16} className="text-primary" />
          <span>الباقات النشطة</span>
        </h3>
        <p className="text-xs text-fg-muted mt-0.5">
          {creator ? 'الباقات اللي يقدر المشتركين يشتركون فيها.' : 'الباقات اللي يقدر الطلاب يشتركون فيها.'}
        </p>
      </div>
      <Link href="/teacher/packages" className="text-xs text-primary font-semibold hover:underline">
        الباقات
      </Link>
    </div>

    {!packages ? (
      <div className="py-6 text-center text-xs text-fg-muted">{UNAVAILABLE_HINT}</div>
    ) : packages.items.length === 0 ? (
      <div className="py-6 text-center text-xs text-fg-muted">
        للحين ما فيه باقات. سوّ أول باقة عشان تبدأ الاشتراكات.
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
        {packages.items.map((pkg) => (
          <div key={pkg.id} className="p-3.5 rounded-md bg-surface-sunken border border-border flex items-center justify-between">
            <div>
              <div className="font-bold text-fg">{pkg.name}</div>
              <div className="text-xs text-fg-muted font-mono mt-0.5">
                {pkg.price ? `${pkg.price} ${currencyLabel(pkg.currency)}` : 'مجانية'} • {packageDuration(pkg)}
              </div>
            </div>
            <Badge variant={pkg.status === 'active' ? 'success' : 'neutral'}>
              {pkg.status === 'active' ? 'نشطة' : pkg.status}
            </Badge>
          </div>
        ))}
      </div>
    )}
  </Card>
);
