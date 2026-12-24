# 02 — كل بوابة صفحة صفحة

لكل صفحة: بيظهر فيها إيه، بتنادي أنهي API (عن طريق أنهي ملف في `apps/web/src/lib/*-api.ts`)، وبتودّي على فين.
"يحتاج" = اللي بيخلّي العنصر يظهر في القائمة؛ الحماية الفعلية في الـ API (شوف 01 §5–6).

---

## A. الموقع العام (بدون دخول)

| الصفحة | بيظهر إيه | API |
|---|---|---|
| `/` | الصفحة الرئيسية للمنصة: أرقام، مدرسين وأكاديميات مميزين، الأسعار. داخل بالفعل؟ يتحول لصفحته | `/public/stats`، `/public/directory/*`، `/public/pricing` |
| `/teachers`، `/academies` | دليل المدرسين والأكاديميات اللي اختاروا يظهروا | `/public/directory/teachers|academies` |
| `/pricing` | أسعار المقاعد للمؤسسات | `/public/pricing` |
| `/about`، `/privacy`، `/terms` | ثابتة | — |
| `/contact` | فورم تواصل ← بيوصل لـ `/platform/settings` | `POST /public/contact` |
| `/register-school` | تسجيل مدرس منفرد (يتفعّل) أو طلب مؤسسة (يتراجع) (W1) | `POST /public/register-school` |
| `/register` → `/register/status` | تسجيل طالب في أكاديمية + متابعة الطلب (W3) | `/public/registration/*` |
| `/login` | دخول المؤسسة (W2)؛ حسابات الديمو بتظهر حسب `/public/config` | `/public/config`، `/tenant/current`، `POST /auth/login` |
| `/a/{slug}` (+ `/courses`، `/courses/[id]`، `/teachers`، `/teachers/[id]`) | صفحة الأكاديمية العامة بقالبها وألوانها | `/public/academy/*` |

## B. بوابة المؤسسة `/admin` — owner، center_admin، المدرس المنفرد

| الصفحة | بيظهر إيه / بيعمل إيه | API (lib) | بيودّي على |
|---|---|---|---|
| `/admin` | حسب نوع الحساب: الأكاديمية (إجماليات وجدول المدرسين واللي ينتظر وآخر التدقيق)، المدرس المنفرد (يومه وإضافة سريعة وطلابه)، صانع المحتوى. ومعاها كارت رابط الصفحة العامة | admin, education, attendance, billing | الصفحات المرتبطة بكل كارت |
| `/admin/users` | كل المستخدمين؛ تفعيل طالب، ربط ولي أمر بابن، طلاب بدون ولي أمر، إعادة باسورد | admin: `/users`، `/parents`، `/students` | `/admin/users/[id]`، `/new` |
| `/admin/users/new` | إضافة طالب (مع ولي أمر)، كادر (بدور وفرع)، ولي أمر | `POST /students|/staff|/parents` | |
| `/admin/users/[id]` | أدوار المستخدم وصلاحياته الفعلية؛ للطالب: اشتراكاته واستحقاقاته + منح/سحب يدوي | `/users/{id}/roles`، `/effective-permissions`، `/students/{id}/entitlements` | |
| `/admin/students/import` | استيراد CSV + السجل | `/students/import`، `/imports` | |
| `/admin/roles` | الأدوار والصلاحيات، إنشاء دور مخصص (مش للمدرس المنفرد) | `/roles`، `/permissions` | |
| `/admin/branches` | الفروع والقاعات (أو "أماكن التدريس" للمنفرد) | `/branches`، `/branches/{id}/classrooms` | |
| `/teacher/packages` (و`/admin/packages` بيحوّل لها) | الباقات والأسعار + إحصائيات — للمالك والمالية | `/packages`، `/packages/course-options` | F3 |
| `/admin/payment-settings` | بيانات التحويل اللي تظهر للطالب | `/billing/payment-settings` | |
| `/admin/capacity` | المقاعد المستخدمة/الحصة + طلب زيادة بإيصال (W9) | `/tenant/capacity`، `/tenant/capacity-requests` | |
| `/admin/academic-settings` | الحد الأدنى للحضور للامتحانات وغيره | `/tenant/academic-settings` | |
| `/admin/settings` | الاسم، اللوجو، الألوان، طريقة الدخول، قبول التسجيل | `/tenant/current`، `/tenant/settings`، `/tenant/logo` | |
| `/admin/integrations` | ربط Google | `/integrations/google` | Google OAuth |
| `/admin/landing` | محرر الصفحة العامة | `/tenant/landing/*` | `/a/{slug}` |
| `/admin/reports` | التقارير | `/reports` | |
| `/admin/audit` | سجل التدقيق | `/audit-logs` | |

الأدمن بيستخدم كمان كل صفحات `/teacher/*` اللي تحت (المقررات، الطلاب، الحضور، الامتحانات، المدفوعات…) بالقائمة بتاعته هو.

## C. بوابة الكادر `/teacher` — teacher، assistant، finance (والأدمن)

| الصفحة | بيظهر إيه / بيعمل إيه | API (lib) | بيودّي على |
|---|---|---|---|
| `/teacher/dashboard` | حصص النهارده والمباشرة، اللي ينتظره (تصحيح، مدفوعات، طلبات تسجيل)، إضافة سريعة، طلابه بالأرقام | education, attendance, assessment, billing | الحصص، التصحيح، المدفوعات |
| `/teacher/courses` | مقرراتي + إنشاء + نشر | `/courses` | `/teacher/courses/[id]` |
| `/teacher/courses/[id]` | Course Builder: وحدات، دروس، مرفقات، غلاف، تقدّم الطلاب، المساعدين | `/courses/{id}/outline|modules|lessons|progress|assistants`، `/lessons/*`، `/materials/*` | بناء امتحان/واجب |
| `/teacher/courses/[id]/exams/[examId]/builder` | بناء الامتحان، بنك الأسئلة، نشر، نماذج الإجابة | assessment `/courses/{id}/exams/*`، `/question-banks` | |
| `/teacher/courses/[id]/assignments/[assignmentId]` | أسئلة الواجب ونماذج الإجابة | `/courses/{id}/assignments/{id}/questions` | |
| `/teacher/exams`، `/teacher/assignments` | نظرة على كل الامتحانات/الواجبات بفلاتر + إنشاء + نشر الدرجات | `/assessments/*-overview` | الـ builder |
| `/teacher/grading` | صندوق التصحيح: محاولات وتسليمات، درجات، نشر جماعي | `/grading/pending`، `.../grade`، `/grading/publish-bulk` | |
| `/teacher/students` | قائمة الطلاب (بنطاقك) بحث وفلاتر | `/students` | `/teacher/students/[id]` |
| `/teacher/students/[id]` | ملف الطالب: بياناته، أكواده، داشبورده | `/students/{id}`، credentials، `/students/{id}/dashboard` | |
| `/teacher/classes` | الشُّعب + إنشاء | `/classes`، `/branches` | `/teacher/classes/[id]` |
| `/teacher/classes/[id]` | طلاب الشعبة، تسكين، جدولة حصص، المساعدين | `/classes/{id}`، `/classes/{id}/students|sessions|assistants` | |
| `/teacher/sessions` | كل الحصص بفلاتر (الحالة والمادة)، بدء وإنهاء ونقل وإلغاء وإعادة فتح | `/sessions` | `/staff/sessions/[id]` |
| `/teacher/attendance` | اختيار شعبة وحصة، كشف طلاب الشعبة بحالتهم، تسجيل الباقي مرة واحدة، تصحيح بسبب، قارئ باركود | `/classes`، `/sessions`، `/sessions/{id}/attendance(/scan)` | `/staff/attendance/scan/[id]` |
| `/teacher/credentials` | أكواد الطلاب: إصدار، إلغاء، استبدال جهاز | `/students/{id}/credentials`، `/credentials/*` | |
| `/teacher/payments` | مراجعة طلبات الدفع، الإيصال، موافقة/رفض، تفويض المساعدين | `/payment-requests/*`، `/me/payment-reviewers` | |
| `/teacher/meetings` | جدولة حصص Meet، إلغاء، حضورها | `/meetings/*` | |
| `/teacher/media` | مكتبة الفيديوهات + ربط/رفع على Drive | `/media`، `/media/uploads` | |
| `/teacher/analytics` | طلاب معرضين للخطر + داشبورد طالب | `/analytics/at-risk`، `/students/{id}/dashboard` | |
| `/teacher/reports` | التقارير (نفس مكوّن الأدمن) | `/reports` | |
| `/teacher/announcements` | إعلانات (W11) | `/announcements/*` | |
| `/teacher/registrations` | طلبات تسجيل الطلاب: موافقة/رفض | `/registration-requests/*` | |
| `/admin/teachers` | كل مدرس بمواده وشعبه وطلابه (للمؤسسات فقط) | `GET /teachers`، `GET /students?teacher_id=` | |
| `/teacher/assistant` | "مهامي كمساعد": حصص النهارده، عدد التصحيح المعلّق | sessions، `/grading/pending` | المسح، التصحيح |
| `/teacher/profile` | ملفي العام (صورة، نبذة، يظهر في الدليل) | `/staff/{id}/public-profile|photo` | `/teachers` |
| `/staff/attendance/scan` | حصص النهارده للمسح | `/offline/today` | `/staff/attendance/scan/[id]` |
| `/staff/attendance/scan/[sessionId]` | شاشة المسح بالكاميرا، تراجع، مين ما انسجّل، حضور تعويضي، إنهاء الحصة | `/attendance/scan`، `/attendance/report` | |
| `/staff/offline` | «حصص اليوم»: مسح وتسجيل وإنهاء، مين باقي، دفع كاش | `/offline/today`، `/sessions/*`، `/cash-payments` | `/staff/attendance/scan/[id]`، `/staff/offline/assessments` |
| `/staff/offline/assessments` | الواجبات والاختبارات الورقية: كتبه / ناقص / ما كتبه بملاحظة، ودرجات الاختبار الورقي | `/sessions/{id}/homework-checks`، `/classes/{id}/offline-assessments`، `/offline-assessments/{id}/scores` | |
| `/staff/sessions/[id]` | تفاصيل الحصة: حضور يدوي، واجب أوفلاين، امتحانات ورقية ودرجاتها | attendance + offline | |

تحويلات قديمة: `/staff` → `/teacher/dashboard`، `/teacher/assessments` → `/teacher/exams`، `/teacher/sessions/[id]` → `/staff/sessions/[id]`، `/teacher/attendance/scan/[id]` → `/staff/attendance/scan/[id]`.

## D. بوابة الطالب `/student`

| الصفحة | بيظهر إيه | API | بيودّي على |
|---|---|---|---|
| `/student/dashboard` | ملخص: مقرراتي وتقدّمي، واجبات قريبة، حصص النهارده، حصص مباشرة، أكاديمياتي | education, assessment, attendance, analytics, `/student/academies` | كل حاجة |
| `/student/courses` | مقرراتي + نسبة التقدّم | `/courses`، `/me/progress` | `/student/courses/[id]` |
| `/student/courses/[id]` | فهرس المقرر (مقفول/مفتوح لكل درس) | `/courses/{id}/outline` | الدرس |
| `/student/courses/[id]/lessons/[lessonId]` | مشغّل الفيديو بعلامة مائية، مرفقات، إكمال | `/lessons`، `/media/{id}/embed`، `/lessons/{id}/events|complete` | الدرس التالي |
| `/student/exams` → `/exam/[c]/[e]` | امتحاناتي → شاشة الامتحان المقفولة | `/courses/{id}/exams/*` | النتيجة |
| `/student/courses/[id]/exams/[examId]/results` | نتيجة المحاولة | `.../results` | نموذج الإجابة |
| `/student/assignments`، `/student/courses/[id]/assignments/[id]` | حل الواجب (نص/ملف/أسئلة) | `/courses/{id}/assignments/*` | |
| `/student/assessments` | واجبات + امتحانات في تبويبات (مش في القائمة) | assessment | |
| `/student/model-answers/[kind]/[courseId]/[id]` | نموذج الإجابة بعد ما يتنشر | `.../model-answers` | |
| `/student/meetings` | الحصص المباشرة + زرار الدخول في وقتها | `/meetings`، `/meetings/{id}/join` | Google Meet |
| `/student/attendance` | سجل الحضور | `/me/attendance` | |
| `/student/card` | بطاقتي: QR بيتجدد كل شوية + طباعة | `/me/attendance-qr` | |
| `/student/grades` | درجاتي + ملخص الأداء | `/students/{id}/grades`، `/dashboard` | |
| `/student/plans` → `/student/plans/[id]/pay` | الباقات → صفحة الدفع وإرفاق الإيصال | `/packages`، `/billing/payment-settings`، `POST /payment-requests` | `/student/payments` |
| `/student/payments` | طلبات الدفع وحالتها والإيصال | `/payment-requests` | |
| `/student/subscriptions` | اشتراكاتي واستحقاقاتي (إيه اللي مفتوح ولحد إمتى) | `/me/subscriptions`، `/me/entitlements` | |
| `/student/profile` | أكوادي وجهازي + طلب تغيير جهاز | credentials، `request-replacement` | |

## E. بوابة ولي الأمر `/parent`

| الصفحة | بيظهر إيه | API |
|---|---|---|
| `/parent/dashboard` | اختيار ابن → ملخص أدائه، آخر درجاته، اشتراكاته | `/me/children`، `/students/{id}/dashboard|grades|subscriptions` |
| `/parent/children` → `/parent/children/[id]` | كل الأبناء → تفاصيل ابن: مقرراته ودرجاته | نفس فوق + `/courses` |
| `/parent/reports` | تقارير الأبناء | `/me/children`، `/reports` |

## F. مشتركة لأي حد داخل مؤسسة

| الصفحة | بيظهر إيه | API |
|---|---|---|
| `/notifications` | الإشعارات + تعليم كمقروء | `/notifications` |
| `/notifications/preferences` | تفضيلات القنوات | `/me/notification-preferences` |
| (في كل صفحة) | البانر/النافذة للإعلانات، بانر جلسة الدعم | `/me/announcements` |

## G. كونسول المنصة `/platform` — سوبر أدمن

| الصفحة | بيظهر إيه / بيعمل إيه | API |
|---|---|---|
| `/platform/login` | دخول المنصة | `POST /platform/auth/login` |
| `/platform/dashboard` | صحة المنصة وأرقامها | `/platform/metrics` |
| `/platform/tenants` | المؤسسات: إنشاء (واختيار الخدمات وقتها)، تعليق/تفعيل، زرار يفتح «الصفحات والصلاحيات» على المؤسسة، ترقية المعلم المستقل لمؤسسة، كود دعم، الظهور في الدليل | `/platform/tenants/*`، `/platform/directory/*` |
| `/platform/capacity` | طلبات السعة + حصص المؤسسات + الافتراضي | `/platform/capacity/*` |
| `/platform/payments` | عرض مدفوعات طلاب المؤسسات وتقاريرها — عرض بس، المؤسسة هي اللي بتراجع (F5) | `/platform/payments/*` |
| `/platform/applications` | طلبات تسجيل المؤسسات: موافقة (تتعمل المؤسسة) أو رفض بسبب (F6) | `/platform/organization-applications/*` |
| `/platform/support-sessions` | جلسات الدعم: بدء بسبب، إنهاء | `/platform/support-sessions` |
| `/platform/storage` | حسابات Google Drive للحوض: أولوية، مساحة، فصل | `/platform/drive-accounts/*` |
| `/platform/audit` | التدقيق على مستوى المنصة | `/platform/audit-logs` |
| `/platform/settings` | إعدادات المنصة (منها زرار حسابات الديمو، الأسعار) + رسائل التواصل | `/platform/settings`، `/platform/contact-messages`، `/platform/pricing` |
