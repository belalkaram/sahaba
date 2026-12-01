'use client';

import React from 'react';

import { Card } from '../../components/ui/card';



import { PublicPage } from '../../components/layout/public-chrome';
export default function PrivacyPage() {
  return (
    <PublicPage>
      <div className="py-12 px-6">
      <div className="max-w-4xl mx-auto space-y-8">
        

        <div>
          <h1 className="text-3xl font-black text-fg">سياسة الخصوصية: بياناتك أمانة عندنا</h1>
          <p className="text-xs text-secondary mt-2">آخر تحديث: سبتمبر 2026</p>
        </div>

        <Card className="p-8 bg-card/60 border-border space-y-6 text-xs text-secondary leading-relaxed">
          <section className="space-y-2">
            <h2 className="text-sm font-bold text-fg">١. كل مؤسسة ولها قاعدتها</h2>
            <p>
              بيانات كل مدرسة أو أكاديمية تنحفظ وتنعالج في قاعدة بيانات منفصلة تماماً، فما فيه أي مؤسسة تقدر توصل لبيانات مؤسسة ثانية.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-fg">٢. وش نجمع من بيانات وليش</h2>
            <p>
              نجمع البيانات الأساسية اللي تحتاجها العملية التعليمية بس: الاسم، الإيميل، الحضور، الدرجات، وسجلات الدخول. وهذي البيانات ما نستخدمها في أي إعلانات خارجية.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-fg">٣. التشفير والأمان</h2>
            <p>
              كل الاتصالات مشفّرة ببروتوكول TLS 1.3، وأسرار الدخول والرموز تنحفظ مشفّرة بخوارزميات SHA-256 وتجزئة ما تنعكس.
            </p>
          </section>
        </Card>
      </div>
    </div>
    </PublicPage>
  );
}
