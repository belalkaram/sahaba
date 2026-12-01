'use client';

import React from 'react';

import { Card } from '../../components/ui/card';



import { PublicPage } from '../../components/layout/public-chrome';
export default function TermsPage() {
  return (
    <PublicPage>
      <div className="py-12 px-6">
      <div className="max-w-4xl mx-auto space-y-8">
        

        <div>
          <h1 className="text-3xl font-black text-fg">الشروط والأحكام</h1>
          <p className="text-xs text-secondary mt-2">آخر تحديث: سبتمبر 2026</p>
        </div>

        <Card className="p-8 bg-card/60 border-border space-y-6 text-xs text-secondary leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-sm font-bold text-fg">١. قبل كل شي</h2>
            <p>
              هذي الشروط تنظّم استخدامك لمنصة سحابة لإدارة التعليم والمؤسسات التعليمية. يوم تستخدم أي جزء من المنصة، فأنت موافق تلتزم بهذي الشروط كاملة.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-fg">٢. حسابك وجهازك</h2>
            <p>
              كل حساب مربوط بجهاز واحد، عشان ما تنشارك الحسابات ولا يتسرّب المحتوى التعليمي. وأنت مسؤول مسؤولية كاملة عن سرية كلمة المرور وكود الدخول حقك.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-fg">٣. المحتوى ملك أصحابه</h2>
            <p>
              كل المواد والفيديوهات والاختبارات اللي ترفعها المؤسسة تبقى ملكها هي وحدها، والمنصة ما تعيد نشرها ولا تشاركها مع أي طرف ثالث.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-fg">٤. الاشتراكات والمدفوعات</h2>
            <p>
              الاشتراكات تنسدد عن طريق القنوات المعتمدة عند كل مؤسسة، ومدة الصلاحية تمشي حسب الباقة المحددة في النظام.
            </p>
          </section>
        </Card>
      </div>
    </div>
    </PublicPage>
  );
}
