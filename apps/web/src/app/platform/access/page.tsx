import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buttonClasses } from '../../../components/ui/button-styles';
import { PageHeader } from '../../../components/ui/page-header';
import { AccessConsole } from '../../../features/platform/access/access-console';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** DAC-5 — what is open, for whom, and what each built-in role may do. `?tenant=<id>` opens it on one academy. */
export default async function PlatformAccessPage({ searchParams }: { searchParams: Promise<{ tenant?: string | string[] }> }) {
  const { tenant } = await searchParams;
  const initialTenant = typeof tenant === 'string' && UUID.test(tenant) ? tenant : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="الصفحات والصلاحيات"
        description="افتح واقفل أي صفحة أو خدمة، على المنصة كلها أو نوع حساب أو مؤسسة وحدة. بتشوف التأثير قبل ما تطبّق."
        actions={
          initialTenant && (
            <Link href="/platform/tenants" className={buttonClasses('secondary', 'sm')}>
              <ArrowRight size={16} aria-hidden /> رجوع للمؤسسات
            </Link>
          )
        }
      />
      <AccessConsole key={initialTenant ?? 'platform'} initialTenant={initialTenant} />
    </div>
  );
}
