'use client';

import React from 'react';
import Link from 'next/link';
import { Card } from '../../components/ui/card';
import { Badge } from '../../components/ui/badge';
import { ShieldIcon, GraduationCapIcon } from '../../components/icons';



import { PublicPage } from '../../components/layout/public-chrome';
export default function AboutPage() {
  return (
    <PublicPage>
      <div className="py-12 px-6 relative overflow-hidden">
      <div className="max-w-4xl mx-auto relative z-10 space-y-12">
        

        <div className="text-center space-y-4">
          <Badge variant="success">مين إحنا ووش نبي</Badge>
          <h1 className="text-3xl sm:text-5xl font-black text-fg">
            نبي التعليم عندنا يكون أسهل، أوضح، وأقرب للناس
          </h1>
          <p className="text-sm text-secondary max-w-2xl mx-auto leading-relaxed">
            سحابة طلعت من فكرة بسيطة: المراكز والأكاديميات والمدارس تستاهل منصة عربية وحدة تمشي معها في الأونلاين والحضوري، بدل ما تتشتت بين أدوات ما تكلّم بعض — ومع هذا كله بياناتها في أمان ومعزولة عن غيرها.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="p-6 bg-card/50 border-border space-y-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary-subtle-fg">
              <ShieldIcon size={20} />
            </div>
            <h2 className="text-base font-bold text-fg">بياناتكم خط أحمر</h2>
            <p className="text-xs text-secondary leading-relaxed">
              بيانات الطلاب والمؤسسات عندنا أمانة. عشان كذا كل مؤسسة لها قاعدة بيانات مستقلة تماماً، والصلاحيات تنفحص في الخادم مع كل طلب — مو بس في الواجهة.
            </p>
          </Card>

          <Card className="p-6 bg-card/50 border-border space-y-3">
            <div className="h-10 w-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary-subtle-fg">
              <GraduationCapIcon size={20} />
            </div>
            <h2 className="text-base font-bold text-fg">الحضوري والأونلاين تحت سقف واحد</h2>
            <p className="text-xs text-secondary leading-relaxed">
              إحنا مو بس منصة كورسات مسجّلة. نمشي معك في شغلك اليومي كله: التحضير في القاعات بالكود، الواجبات وتسليمها، متابعة أولياء الأمور، لين الحصص المباشرة.
            </p>
          </Card>
        </div>

        <div className="p-8 rounded-2xl bg-card/40 border border-border text-center space-y-4">
          <h3 className="text-lg font-bold text-fg">تبي مؤسستك تنضم لنا؟</h3>
          <p className="text-xs text-secondary max-w-lg mx-auto">
            كلّم فريقنا ونوريك المنصة على الطبيعة، ونفصّلها على احتياج مدرستك أو مركزك.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <Link
              href="/register-school"
              className="px-6 py-2.5 rounded-lg bg-primary hover:bg-primary text-primary-fg font-bold text-xs shadow-lg shadow-primary/30 transition-all"
            >
              سجّل أكاديميتك
            </Link>
            <Link
              href="/contact"
              className="px-6 py-2.5 rounded-lg bg-card border-border border hover:bg-background hover:border-border hover:border text-fg font-semibold text-xs border border-border transition-all"
            >
              كلّم فريق المبيعات
            </Link>
          </div>
        </div>
      </div>
    </div>
    </PublicPage>
  );
}
