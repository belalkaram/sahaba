import React from 'react';
import Link from 'next/link';
import { Card } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { Button } from '../../components/ui/button';
import { PublicPage } from '../../components/layout/public-chrome';
import { getLandingPricing } from '../../features/landing/server-data';
import { Check, HelpCircle, KeyRound, ShieldCheck, Sparkles } from 'lucide-react';
import { IconNext } from '../../components/icons/directional';

// Keep in step with LANDING_REVALIDATE_SECONDS (route segment config must be a literal).
export const revalidate = 300;

const DEFAULT_HEADLINE = 'الطالب ما يدفع للمنصة ولا ريال. الأكاديمية أو المدرس هم اللي يشترون المقاعد (طالب = كود).';

/**
 * OD-39 / ADR-006 (PLAT-FEE-1): students pay the platform nothing; academies and independent teachers buy seats
 * (one student = one code = one device) from the platform, by manual bank transfer reviewed by the super admin.
 * No seat price is shown: it is agreed with the platform team (not set in the product yet).
 *
 * A server component (PERF-05): the pricing comes from the API on the server, like the landing's
 * pricing section, so it is in the HTML. When the API cannot be reached the page keeps the policy
 * wording below (no figures are invented); the student fee shown is the OD-39 policy, not API data.
 */
export default async function PricingPage() {
  const pricing = await getLandingPricing();

  const academyFeatures = [
    'قاعدة بيانات مستقلة لكل مؤسسة أو معلم مستقل',
    'كل مقعد = طالب واحد بكود واحد يشتغل على جهاز واحد',
    'تبدأ بعدد مقاعد وقت التسجيل، وتزوّد متى ما احتجت',
    'الزيادة بتحويل بنكي، وإدارة المنصة تراجعه وتضيف لك المقاعد',
    'تحضير بمسح QR، واجبات واختبارات، وتقارير وتنبيهات لأولياء الأمور',
    'حسابات المساعدين وأولياء الأمور ما تاكل من مقاعدك',
  ];

  const studentFeatures = [
    'ولا ريال رسوم شهرية للمنصة على الطالب',
    'بطاقة رقمية للحضور، ودروس وواجبات واختبارات',
    'ربط مع ولي الأمر عشان توصله تنبيهات الحضور والدرجات',
    'إذا الأكاديمية عندها باقات مدفوعة، الطالب يدفع لها هي حسب باقتها',
  ];

  return (
    <PublicPage>
      <div className="relative overflow-hidden px-6 py-12 text-start">
        <div className="pointer-events-none absolute left-1/2 top-1/4 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-primary/10 blur-[160px]" />

        <div className="relative z-10 mx-auto max-w-6xl space-y-16">
          <div className="mx-auto max-w-3xl space-y-4 text-center">
            <Badge variant="success" size="sm">
              <Sparkles size={12} className="me-1 inline" />
              تدفع على قد طلابك
            </Badge>
            <h1 className="text-3xl font-black tracking-tight text-fg sm:text-5xl">{pricing?.headline || DEFAULT_HEADLINE}</h1>
            <p className="mx-auto max-w-2xl text-sm leading-relaxed text-fg-muted sm:text-base">
              الأكاديمية أو المدرس المستقل يدفع على عدد الطلاب وبس. كل طالب له كود واحد على جهاز واحد، وإذا يبي جهاز ثاني فهذا مقعد زيادة.
            </p>
          </div>

          <div className="mx-auto grid max-w-5xl grid-cols-1 items-stretch gap-8 md:grid-cols-2">
            <Card className="relative flex flex-col justify-between rounded-2xl border-primary/40 bg-surface p-8 shadow-md ring-1 ring-primary/20">
              <div className="space-y-6">
                <div>
                  <Badge variant="brand" size="sm" className="mb-2">
                    للأكاديميات والمدرسين المستقلين
                  </Badge>
                  <h2 className="text-2xl font-bold text-fg">مقاعد على قد طلابك</h2>
                  <p className="mt-1 text-xs leading-relaxed text-fg-muted">سعر المقعد نتفق عليه مع فريق المنصة. كلّمنا ونعطيك التفاصيل كاملة.</p>
                </div>
                <div className="flex items-center gap-2 border-t border-border pt-4 text-sm font-semibold text-fg">
                  <KeyRound size={18} className="text-primary" aria-hidden /> طالب = كود = جهاز واحد
                </div>
                <FeatureList items={academyFeatures} />
              </div>
              <div className="mt-8 grid gap-2 border-t border-border pt-8 sm:grid-cols-2">
                <Link href="/register-school" className="block">
                  <Button variant="primary" className="w-full py-2.5 text-xs font-semibold">
                    <span>سجّل أكاديميتك الحين</span>
                    <IconNext size={14} className="ms-1.5" />
                  </Button>
                </Link>
                <Link href="/contact" className="block">
                  <Button variant="secondary" className="w-full py-2.5 text-xs font-semibold">
                    كلّمنا عن الأسعار
                  </Button>
                </Link>
              </div>
            </Card>

            <Card className="relative flex flex-col justify-between rounded-2xl border-border bg-surface p-8 shadow-xs">
              <div className="space-y-6">
                <div>
                  <Badge variant="neutral" size="sm" className="mb-2">
                    للطلاب وأولياء الأمور
                  </Badge>
                  <h2 className="text-2xl font-bold text-fg">ولا ريال للمنصة</h2>
                </div>
                <div className="border-t border-border pt-2">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-4xl font-black text-fg sm:text-5xl">0</span>
                    <span className="font-sans text-lg font-bold text-fg-muted">{pricing?.currency === 'SAR' || !pricing ? 'ريال' : pricing.currency} للمنصة</span>
                  </div>
                </div>
                <FeatureList items={studentFeatures} />
              </div>
              <div className="mt-8 border-t border-border pt-8">
                <Link href="/register" className="block w-full">
                  <Button variant="secondary" className="w-full py-2.5 text-xs font-semibold">
                    <span>سجّل كطالب</span>
                    <IconNext size={14} className="ms-1.5" />
                  </Button>
                </Link>
              </div>
            </Card>
          </div>

          <div className="mx-auto flex max-w-4xl flex-col items-center gap-5 rounded-2xl border border-border bg-surface-raised p-6 sm:flex-row">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary-subtle-fg">
              <ShieldCheck size={28} />
            </div>
            <div className="space-y-1 text-center sm:text-start">
              <h3 className="text-sm font-bold text-fg">كل مؤسسة ولها قاعدتها</h3>
              <p className="text-xs leading-relaxed text-fg-muted">كل مؤسسة أو معلم مستقل له مساحته وقاعدة بياناته، فسجلات الحضور والدرجات ما تختلط بين أحد.</p>
            </div>
          </div>

          <div className="mx-auto max-w-3xl space-y-6 pt-4">
            <div className="space-y-2 text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                <HelpCircle size={14} />
                <span>أسئلتكم</span>
              </div>
              <h2 className="text-xl font-bold text-fg sm:text-2xl">كل اللي تبي تعرفه عن الأسعار</h2>
            </div>
            <div className="grid grid-cols-1 gap-4">
              <Faq q="وش يعني «مقعد»؟" a="المقعد = طالب واحد بكود واحد على جهاز واحد. إذا الطالب يبي جهاز ثاني يحتاج كود زيادة، وهذا مقعد زيادة. أما تغيير الجهاز (وقفل القديم) فما ياكل مقعد." />
              <Faq q="كيف أزوّد المقاعد؟" a="من لوحة الأكاديمية ادخل «السعة»: حوّل المبلغ، واكتب كم مقعد تبي، وارفق الإثبات. إدارة المنصة تراجع الطلب وتضيف المقاعد. الدفع حالياً بتحويل بنكي يدوي." />
              <Faq q="الطالب يدفع شي للمنصة؟" a="لا. ممكن يدفع للأكاديمية إذا عندها باقات مدفوعة، بس للمنصة ولا ريال." />
            </div>
          </div>
        </div>
      </div>
    </PublicPage>
  );
}

function FeatureList({ items }: { items: string[] }) {
  return (
    <ul className="space-y-3 pt-2 text-xs text-fg">
      {items.map((feat) => (
        <li key={feat} className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-success-subtle text-success">
            <Check size={11} strokeWidth={2.5} />
          </div>
          <span className="leading-relaxed">{feat}</span>
        </li>
      ))}
    </ul>
  );
}

function Faq({ q, a }: { q: string; a: string }) {
  return (
    <Card className="space-y-2 border-border bg-surface p-5">
      <h4 className="text-sm font-bold text-fg">{q}</h4>
      <p className="text-xs leading-relaxed text-fg-muted">{a}</p>
    </Card>
  );
}
