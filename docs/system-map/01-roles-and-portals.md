# 01 — الأدوار والبوابات: مين إنت، وبتشوف إيه

المصادر: `apps/api/config/authorization.php` (الصلاحيات والأدوار)، `apps/api/config/tenant_profiles.php` (أنواع المؤسسات)، `apps/api/app/Domain/Authorization/Services/AuthPayloadBuilder.php` (حساب الـ experience)، `apps/web/src/config/navigation-registry.ts` (القوائم)، `apps/web/src/context/auth-context.tsx` (`homePathFor`).

---

## 1. طبقتين من المستخدمين

| الطبقة | الجدول | الدخول | التوكن | يشوف إيه |
|---|---|---|---|---|
| **المنصة** (سوبر أدمن، دعم فني) | `platform_users` (Control DB) | `/platform/login` → `POST /platform/auth/login` | `platform.auth`، محفوظ في sessionStorage | كل المؤسسات من فوق: إنشاء، تعليق، modules، سعة، تخزين، دعم، إعدادات المنصة |
| **المؤسسة** (كل الباقي) | `users` جوه DB المؤسسة | `/login` (لازم slug المؤسسة) → `POST /auth/login` | `tenant.auth`، توكن لمؤسسة واحدة بس | المؤسسة دي بس |

> مفيش "حساب واحد لكل المؤسسات" لحد دلوقتي. المدرس اللي شغّال منفرد **و** جوه مركز (OD-25) محتاج حسابين منفصلين؛ هوية الكادر العامة + مبدّل المؤسسات لسه **ما اتنفذتش** (مفيش `global_staff_identities` في الكود). الطالب عنده `GET /student/academies` بيجمع الأكاديميات اللي هو فيها، بس الدخول برضه لكل أكاديمية لوحدها.

## 2. أنواع المؤسسات وأدوارها

| نوع المؤسسة | الأدوار اللي بتتعمل لها | ملاحظات |
|---|---|---|
| `individual_teacher` (مدرس منفرد) | `owner` (= المدرس نفسه)، `assistant`، `student`، `parent` | المدرس المنفرد **هو الـ owner** فبيدخل بوابة `/admin` (OD-36). مفيش شاشة "الأدوار والصلاحيات"، و"الفروع" اسمها "أماكن التدريس والقاعات" (OD-24). ممكن يتحوّل لمؤسسة من الكونسول (`convert-to-organization`). |
| `organization` (center / academy / school / institute) | الـ 8 أدوار كلهم | هيكل كامل. |

## 3. إزاي النظام بيقرر "إنت أنهي بوابة"

ده بيحصل في الباك إند (`AuthPayloadBuilder::build`) ويرجع في `GET /auth/me`:

```mermaid
flowchart TD
  U[مستخدم دخل] --> S{عنده ملف طالب؟}
  S -- أيوه --> ES[experience = student → /student/dashboard]
  S -- لأ --> P{عنده ملف ولي أمر؟}
  P -- أيوه --> EP[experience = parent → /parent/dashboard]
  P -- لأ --> A{"عنده أي صلاحية تبدأ بـ\nusers. / roles. / tenant. / audit.\nأو دوره owner؟"}
  A -- أيوه --> EA[experience = admin → /admin]
  A -- لأ --> EST[experience = staff → /teacher/dashboard]
```

النتيجة لكل دور نظام:

| الدور | الاسم بالعربي | الـ experience | الصفحة الرئيسية | ليه |
|---|---|---|---|---|
| `owner` | مالك المؤسسة / المدرس المنفرد | **admin** | `/admin` | دوره owner |
| `center_admin` | مدير المركز | **admin** | `/admin` | عنده `users.*` و`roles.view` و`audit.view` |
| `branch_manager` | مدير الفرع | **staff** | `/teacher/dashboard` | صلاحياته الإدارية بنطاق فرعه بس، و`admin` محتاجة نطاق المؤسسة (OD-50، F4) |
| `teacher` | مدرس جوه مؤسسة | **staff** | `/teacher/dashboard` | مفيش صلاحيات إدارية |
| `assistant` | مساعد | **staff** | `/teacher/dashboard` | |
| `finance` | المالية | **staff** | `/teacher/dashboard` | بيدير الباقات من `/teacher/packages` ويمنح/يسحب الوصول من صفحة الطالب (F3) |
| `student` | طالب | **student** | `/student/dashboard` | ملف طالب |
| `parent` | ولي أمر | **parent** | `/parent/dashboard` | ملف ولي أمر |
| دور مخصص | اللي المؤسسة تعمله | admin أو staff | حسب صلاحياته | نفس القاعدة |

**مهم:** القرار مبني على **الصلاحيات** مش على اسم الدور. لو اديت مساعد صلاحية `users.view`، هيتحول لبوابة admin.

## 4. حماية كل بوابة في الواجهة

| المسار | الحارس | مين يدخل |
|---|---|---|
| `/admin/*` | `ExperienceGuard allow="admin"` | admin بس |
| `/teacher/*` | `ExperienceGuard allow={['admin','staff']}` | admin و staff (عشان الأدمن بيستخدم صفحات مشتركة زي المقررات والمدفوعات) |
| `/student/*` | `ExperienceGuard allow="student"` | طالب |
| `/parent/*` | `ExperienceGuard allow="parent"` | ولي أمر |
| `/staff/*` | `ExperienceGuard` (admin، staff) + `AppShell` — زي `/teacher` (F5) | |
| `/exam/[courseId]/[examId]` | صفحة الامتحان المقفولة (lockdown) — خارج AppShell | طالب |
| `/notifications/*` | توكن | أي حد داخل مؤسسة |
| `/platform/*` | حارس client-side على توكن المنصة | سوبر أدمن |

لو حد فتح بوابة مش بتاعته: بيشوف **صفحة 403 واضحة** فيها زرار يرجّعه لصفحته (مش redirect صامت).

## 5. الـ Modules: إيه اللي بيتقفل لما موديول يتقفل

السوبر أدمن بيتحكم فيها من `/platform/tenants` ← modules (`PUT /platform/tenants/{id}/modules`). لما موديول يتقفل: الـ routes بتاعته ترجع `403 MODULE_DISABLED`، وعناصره بتختفي من القائمة.

| Module | بيقفل في الـ API | بيخفي من القائمة |
|---|---|---|
| `online` | المقررات، الدروس، المواد، التسجيل في مقرر، الحصص المباشرة (Meet)، الوسائط والرفع | المقررات، الحصص المباشرة، مكتبة الوسائط، "موادي" للطالب |
| `offline` | الفروع، القاعات، الشُّعب، حصص الأوفلاين، الحضور، الواجب الأوفلاين، الامتحانات الورقية | الحصص والحضور، الشُّعب، الحصص، الفروع، "سجل الحضور" و"بطاقتي" للطالب |
| `assessment` | الواجبات، الامتحانات، بنوك الأسئلة، التصحيح، الدرجات، نماذج الإجابة | الاختبارات، الواجبات، التصحيح، "واجباتي/اختباراتي" للطالب |
| `billing` | الباقات، طلبات الدفع، إعدادات الدفع، الاشتراكات، الاستحقاقات | مراجعة المدفوعات، الباقات، وسائل الدفع، "باقات/اشتراكاتي/مدفوعاتي" للطالب |
| `credentials` | الأكواد، تفعيلها، الأجهزة | أكواد الدخول والأجهزة |
| `analytics` | المقاييس، داشبورد الطالب التحليلي، التقارير، at-risk | التحليلات، التقارير، تقارير ولي الأمر |
| `parents` | لو مقفول: ولي الأمر (من غير ملف طالب) مايقدرش يدخل — `403 MODULE_DISABLED` (F1) | عناصر قائمة ولي الأمر |
| `core` | دايمًا شغّال | |

فوق الـ modules في كمان فلترين في القائمة بس:
- **services** (`online`/`offline` على مستوى المؤسسة، OD-31).
- **mode الطالب** (OD-32): طالب `offline` بيختفي عنده موادي/الحصص المباشرة/اختباراتي/واجباتي (والباك إند كمان بيمنعه).

## 6. مصفوفة الصلاحيات المختصرة (الأدوار الافتراضية)

الخانة فيها **النطاق**: T = المؤسسة كلها، B = الفرع، O = حاجاته (own)، A = المسند له (assigned)، S = نفسه، L = عياله (linked)، — = لأ.

| المجال | owner | center_admin | branch_manager | teacher | assistant | finance | student | parent |
|---|---|---|---|---|---|---|---|---|
| إعدادات المؤسسة `tenant.settings` | T | — | — | — | — | — | — | — |
| الهوية والصفحة العامة `tenant.branding` | T | T | — | — | — | — | — | — |
| المستخدمين (عرض/إنشاء/تعديل) | T | T | عرض B | — | — | — | — | — |
| الأدوار `roles.view/manage` | T/T | عرض T | — | — | — | — | — | — |
| سجل التدقيق | T | T | — | — | — | — | — | — |
| إرسال إعلانات | T | T | — | O | — | — | — | — |
| الطلاب عرض | T | T | B | O | A | T | S | L |
| الطلاب إنشاء/تعديل | T | T | B | — | — | — | تعديل S | — |
| أولياء الأمور إدارة | T | T | عرض B | — | — | — | — | — |
| الكادر `staff.manage` | T | T | — | — | — | — | — | — |
| المقررات والدروس (إنشاء/تعديل/نشر) | T | T (بدون حذف) | عرض B | إنشاء T، الباقي O | عرض A | — | عرض S | عرض L |
| الوسائط رفع | T | T | — | O | — | — | — | — |
| الحصص المباشرة | T | T | — | O | — | — | عرض S | — |
| الفروع `branches.manage` | T | — | — | — | — | — | — | — |
| القاعات `classrooms.manage` | T | T | B | — | — | — | — | — |
| الشُّعب وحصص الأوفلاين | T | T | B | O (إنشاء شعبة T) | عرض + تعديل حصة A | — | عرض S | عرض L |
| الحضور رصد/مسح/تصحيح | T | T | B | O | A | — | عرض S | عرض L |
| واجب أوفلاين ودرجات ورقية | T | T | B | O | A | — | — | — |
| الواجبات والامتحانات (إنشاء) | T | T | عرض B | O | عرض A | — | عرض S | عرض L (واجبات) |
| التصحيح | T | T | — | O | A | — | — | — |
| الدرجات عرض | T | T | B | O | A | — | S | L |
| الباقات | T | T | — | — | — | T | عرض T | — |
| المدفوعات عرض | T | T | — | O | A | T | S | L |
| **المدفوعات موافقة/رفض** | **—** | **—** | — | **O** | **A** (لو المدرس سمح) | **—** | — | — |
| الاشتراكات والاستحقاقات | T | T | — | — | — | T | عرض S | عرض L |
| الأكواد إصدار/أجهزة | T | T | B | — | A | — | عرض S | — |
| الأكواد إلغاء | T | T | — | — | — | — | — | — |
| التحليلات | T | T | B | O | — | — | S | L |
| التقارير | T | T | عرض B | عرض O | — | عرض+تحميل T | — | — |

> ملاحظة على المدفوعات (OD-34 بعد تعديل PAY-REV-2، 2026-12-02): **اللي بيوافق على دفع باقة هو المدرس** (للباقات اللي بتغطي مقرراته + باقات المؤسسة العامة)، **أو مساعدينه لو هو سمح لهم** من `/me/payment-reviewers`. المالك ومدير المركز والمالية **بيشوفوا بس**. المنصة **مش بتوافق** على مدفوعات الباقات (`403 ACADEMY_REVIEWS_PACKAGES`)؛ المنصة بتوافق بس على **طلبات السعة** من المؤسسة (OD-39).
>
> في المدرس المنفرد: الـ owner بياخد `payments.approve/reject` بنطاق المؤسسة (F2، OD-34). لو اتحول لمؤسسة بياخد دور `teacher` ويراجع مدفوعات مقرراته بس.

## 7. قائمة كل بوابة (اللي بيظهر في الـ sidebar)

العنصر بيظهر لو: الـ experience مطابق **و** الموديول شغّال **و** عندك صلاحية واحدة على الأقل من المطلوب.

**الأقسام (2026-12-24):** القائمة الجانبية فيها أقسام بس، وصفحات القسم المفتوح بتظهر تبويبات فوق الصفحة بشكل زرار التبديل في صفحة الدخول. القسم مالوش قفل ولا صلاحية ولا رابط لوحده: لو مفيش صفحة مفتوحة جواه بيختفي، ولو صفحة واحدة بيبقى رابط مباشر باسمها. المصدر: `apps/web/src/config/navigation-registry.ts` (`NAV_SECTIONS`). الأسماء تحت هي أسماء سجل الصفحات (`config/access_registry.php`)، والسوبر أدمن يقدر يغيّرها هي وترتيبها.

### بوابة المؤسسة `/admin` (owner، center_admin، المدرس المنفرد)

| القسم | التبويب | المسار | يحتاج |
|---|---|---|---|
| الرئيسية | لوحة المؤسسة (المدرس المنفرد: لوحة المدرس) | `/admin` | — |
| المدرسون | المدرسون | `/admin/teachers` | teachers.view (الأكاديميات بس) |
| الطلاب | الطلاب | `/teacher/students` | students.view |
| | طلبات التسجيل | `/teacher/registrations` | registrations.review (المساعد: بعد سماح المدرس، OD-62) |
| | أكواد الدخول والأجهزة | `/teacher/credentials` | credentials + credentials.view |
| | السعة | `/admin/capacity` | capacity.request أو students.view |
| المواد والمحتوى | المواد | `/teacher/courses` | online + courses.view/create |
| | الحصص المباشرة / مكتبة الوسائط | `/teacher/meetings`، `/teacher/media` | online |
| الواجبات والاختبارات | الواجبات / الاختبارات / التصحيح والنتائج | `/teacher/assignments`، `/teacher/exams`، `/teacher/grading` | assessment + الصلاحية |
| الأوفلاين | حصص اليوم | `/staff/offline` | offline + sessions.view أو attendance.scan |
| | الحضور | `/teacher/attendance` | offline + attendance.view/scan |
| | الحصص / الجدول الأسبوعي | `/teacher/sessions`، `/staff/schedule` | offline + sessions.view |
| | الشعب | `/teacher/classes` | offline + classes.view |
| | الواجبات والاختبارات الورقية | `/staff/offline/assessments` | offline + الصلاحية |
| | الفروع والقاعات | `/admin/branches` | offline + branches.view أو classrooms.view |
| المالية | مراجعة المدفوعات | `/teacher/payments` | billing + payments.* |
| | الباقات | `/teacher/packages` | billing + packages.* |
| | وسائل الدفع | `/admin/payment-settings` | billing + settings.payment_methods |
| المتابعة والتواصل | التحليلات / التقارير | `/teacher/analytics`، `/admin/reports` | analytics + الصلاحية |
| | الإعلانات | `/teacher/announcements` | announcements.view |
| الإعدادات: الفريق | المستخدمون | `/admin/users` | users.view / students.view / staff.view |
| | الأدوار والصلاحيات | `/admin/roles` | roles.view |
| الإعدادات | إعدادات المؤسسة (المدرس المنفرد: إعداداتي) | `/admin/settings` | settings.identity / tenant.branding / roles.view |
| | الإعدادات الأكاديمية | `/admin/academic-settings` | settings.academic |
| | صفحتي العامة | `/admin/landing` | tenant.branding |
| | التكاملات / ربط واتساب | `/admin/integrations`، `/admin/waapi` | integrations.* أو roles.view |
| | سجل التدقيق | `/admin/audit` | audit.view |
| | خطة المنصة والفواتير | `/admin/plan` | platform_plan.view |

**الصفحة الرئيسية مختلفة حسب نوع الحساب:** المدرس المنفرد بيشوف يومه (حصص اليوم والمباشرة، اللي ينتظره، إضافة سريعة، طلابه بالأرقام). الأكاديمية بتشوف الإجماليات وجدول المدرسين. صانع المحتوى له صفحته. كل اختصار بيختفي لو صفحته مقفولة. واللي يقدر يفتح `/admin/landing` بيلاقي كارت «صفحتك العامة جاهزة» بالرابط.

### بوابة الكادر `/teacher` (teacher، assistant، finance)

نفس الأقسام فوق حسب الصلاحية، بالإضافة لـ:
- لوحة التحكم `/teacher/dashboard`
- التقارير `/teacher/reports` (بدل `/admin/reports`)
- ملفي العام `/teacher/profile` من قائمة الحساب فوق (صورته ونبذته في دليل المدرسين)

اللي **مش** بيظهر للكادر: أي حاجة تحت `/admin/*` (السعة، المستخدمين، الأدوار، الفروع، الإعدادات…).

عمليًا:
- **المدرس** بيشوف: مقرراته، طلابه، شُعبه وحصصه وحضورها، امتحاناته وواجباته وتصحيحها، الحصص المباشرة، الوسائط، التحليلات، الإعلانات لطلابه، مدفوعات باقاته (ويوافق عليها)، ملفه العام.
- **المساعد** بيشوف: الطلاب والمقررات والشُّعب **المسندة له بس**، الحضور والمسح، التصحيح، الأكواد والأجهزة، "مهامي كمساعد"، والمدفوعات لو مدرس فوّضه.
- **المالية** بيشوف: الطلاب، مراجعة المدفوعات (عرض بس)، التقارير، الباقات (`/teacher/packages`)، ووصول الطالب من صفحته (F3).

### بوابة الطالب `/student`

| القسم | التبويب | المسار | شرط |
|---|---|---|---|
| الرئيسية | الرئيسية | `/student/dashboard` | — |
| موادي | موادي / الحصص المباشرة | `/student/courses`، `/student/meetings` | online + الطالب مش offline |
| الواجبات والاختبارات | واجباتي / اختباراتي | `/student/assignments`، `/student/exams` | assessment + مش offline |
| | درجاتي وشهاداتي | `/student/grades` | assessment أو offline |
| الحضور والبطاقة | سجل الحضور / بطاقتي الرقمية (QR) | `/student/attendance`، `/student/card` | offline |
| اشتراكاتي ومدفوعاتي | باقات الاشتراك / اشتراكاتي / مدفوعاتي / أقساطي | `/student/plans`، `/subscriptions`، `/payments`، `/instalments` | billing |
| قائمة الحساب | ملفي وجهازي | `/student/profile` | — |

### بوابة ولي الأمر `/parent`

| العنصر | المسار | شرط |
|---|---|---|
| ملخص عيالي | `/parent/dashboard` | — |
| درجات عيالي | `/parent/children` → `/parent/children/[id]` | — |
| تقارير عيالي | `/parent/reports` | analytics |

ولي الأمر **بيشوف بس**؛ مفيش أي فعل (دفع، تسجيل، رسائل) من بوابته.

### كونسول المنصة `/platform` (سوبر أدمن)

نظرة عامة، المؤسسات (المؤسسات التعليمية، طلبات تسجيل المؤسسات، السعة وطلبات الزيادة)، الصفحات والصلاحيات، المالية (خطط وفواتير المنصة، مراجعة المدفوعات)، الدعم والسجل (جلسات الدعم الفني، سجل التدقيق العام)، الإعدادات (إعدادات المنصة والرسائل، تخزين الفيديوهات، رسائل واتساب).
