import { PageHeader } from '../../../components/ui/page-header';
import { AccessConsole } from '../../../features/platform/access/access-console';

/** DAC-5 — what is open, for whom, and what each built-in role may do. */
export default function PlatformAccessPage() {
  return (
    <div className="space-y-6">
      <PageHeader title="التحكم في الصفحات والصلاحيات" description="افتح واقفل أي صفحة أو خدمة، على المنصة كلها أو نوع حساب أو مؤسسة وحدة. بتشوف التأثير قبل ما تطبّق." />
      <AccessConsole />
    </div>
  );
}
