# 03 — الرحلات الكاملة (Workflows): إيه بيحصل، بالترتيب، ومين بينادي إيه

كل رحلة: الخطوات، مين بيعملها، الصفحة، الـ API، وإيه اللي بيتغيّر في الداتا. المصادر جنب كل رحلة.

---

## W1. مؤسسة أو مدرس منفرد بيشترك في المنصة

المصدر: `SchoolRegistrationController`، `TenantProvisioningService`.

```mermaid
sequenceDiagram
  actor O as صاحب المؤسسة / المدرس
  participant W as /register-school
  participant API as POST /public/register-school
  participant PR as TenantProvisioningService
  actor SA as السوبر أدمن
  O->>W: الاسم، النوع، الـ slug، الخدمات (online/offline)، بياناته
  W->>API: إرسال
  alt مدرس منفرد
    API->>PR: provision()
    PR->>PR: tenant + DB خاص + modules + الأدوار حسب النوع
    PR->>PR: يعمل user للمالك بدور owner (staff_type: teacher)
    API-->>W: 201 + login_url = /login?tenant={slug}
    O->>O: يدخل → experience = admin → /admin
  else مؤسسة (OD-26، F6)
    API->>API: organization_applications (pending، الباسورد متخزّن hash)
    API-->>W: 202 status = pending_review
    SA->>API: /platform/applications → approve
    API->>PR: provision() بنفس حساب المالك اللي اختاره
    Note over SA,API: أو reject بسبب، والـ slug يتحرر
  end
```

بعدها المالك بيكمّل الإعداد من `/admin`:
1. **إعدادات المؤسسة** `/admin/settings` — الاسم، اللوجو، اللون، طريقة الدخول (`password` / `coupon` / `hybrid`)، وهل بتقبل طلبات تسجيل.
2. **الإعدادات الأكاديمية** `/admin/academic-settings` — منها الحد الأدنى للحضور لدخول الامتحان (OD-35).
3. **وسائل الدفع** `/admin/payment-settings` — بيانات التحويل اللي هتظهر للطالب.
4. **التكاملات** `/admin/integrations` — ربط Google (Drive للفيديوهات، Calendar/Meet للحصص المباشرة).
5. **الفروع والقاعات** `/admin/branches` (لو offline).
6. **المستخدمون** `/admin/users/new` — إضافة كادر (مدرس/مساعد/مالية) وطلاب وأولياء أمور، أو استيراد CSV من `/admin/students/import`.
7. **الباقات** `/teacher/packages` (لو billing).
8. **صفحتي العامة** `/admin/landing` — صفحة الأكاديمية على `/a/{slug}`.

> OD-26 متنفذ (F6، 2026-12-02): المؤسسة بتبقى طلب في `organization_applications` لحد ما السوبر أدمن يوافق من `/platform/applications`؛ المدرس المنفرد بيتفعّل على طول.

## W2. الدخول (Login)

المصدر: `LoginController`، `apps/web/src/app/login/page.tsx`، `auth-context.tsx`.

```mermaid
flowchart TD
  A["/login?tenant=slug"] --> B{"طريقة الدخول\n(auth_mode للمؤسسة)"}
  B -- password/hybrid --> C["إيميل أو موبايل + باسورد"]
  B -- coupon/hybrid --> D["كود + secret + بصمة الجهاز"]
  C --> E["POST /auth/login (X-Tenant-Slug)"]
  D --> E
  E --> F{"كوبون؟"}
  F -- أيوه --> G{"الكود: موجود؟ مش ملغي؟ مش منتهي؟ الـ secret صح؟"}
  G -- أول مرة --> H["pending → active + يربط الجهاز ده"]
  G -- جهاز تاني --> X["مرفوض: الكود مربوط بجهاز تاني"]
  H --> T
  F -- لأ --> T["توكن للمؤسسة دي"]
  T --> M["GET /auth/me → user, persona, roles, permissions+scopes, tenant(modules, services), experience"]
  M --> R["homePathFor(experience) → /admin | /teacher/dashboard | /student/dashboard | /parent/dashboard"]
```

- التوكن بيتحفظ في localStorage ومتنسخ في cookie (`lms_auth_token`) عشان `proxy.ts` يشوفه، ومعاه cookie `lms_home` بالصفحة الرئيسية.
- أي 401 من أي API → خروج وتحويل لـ `/login`.

## W3. الطالب بيوصل للمؤسسة (3 طرق)

### (أ) الطالب يسجّل نفسه — `/register`
المصدر: `PublicRegistrationController`، `StudentRegistrationService`، `RegistrationRequestController`.

```mermaid
sequenceDiagram
  actor S as طالب (أو ولي أمره)
  participant R as /register
  participant API as API
  actor ST as كادر عنده registrations.review
  S->>R: يختار الأكاديمية (GET /public/registration/academies) — بس اللي accepts_registrations
  R->>API: POST /public/registration (بياناته + ولي الأمر + باسورد)
  API-->>S: رقم متابعة → /register/status
  ST->>API: /teacher/registrations — GET /registration-requests
  ST->>API: POST /registration-requests/{id}/approve
  API->>API: يعمل حساب الطالب + ولي الأمر (OD-33) — يتحسب من السعة
  S->>S: يدخل بالموبايل + الباسورد اللي اختارها
```

### (ب) الكادر يضيفه — `/admin/users/new`
`POST /students` (لازم بيانات ولي الأمر). السعة بتتفحص (`TenantCapacityService::assertCanAdd`) — لو مليانة: خطأ وطلب سعة (W9).

### (ج) استيراد CSV — `/admin/students/import`
`POST /students/import` → سجل الاستيراد في `GET /imports`.

بعد ما الطالب يتعمل، الوصول للمحتوى **مش** تلقائي: لازم (W4) دفع باقة، أو استحقاق يدوي من `/admin/users/[id]`، أو المقرر مجاني (`is_free`)، أو تسكينه في شعبة أوفلاين.

## W4. الفلوس: باقة ← دفع ← اشتراك ← استحقاق ← وصول للمحتوى

المصدر: `PaymentRequestController`، `PaymentReviewService`، `PaymentReviewScope`، `ContentAccessPolicy`. القرار: OD-34 (PAY-REV-2).

```mermaid
sequenceDiagram
  actor A as الأدمن/المالية
  actor S as الطالب
  actor T as المدرس (أو مساعده المفوَّض)
  participant API as API
  A->>API: /teacher/packages — POST /packages (السعر + المقررات/الاستحقاقات اللي بتفتحها)
  A->>API: /admin/payment-settings — PUT /billing/payment-settings
  S->>API: /student/plans — GET /packages
  S->>API: /student/plans/[id]/pay — GET /billing/payment-settings
  S->>API: POST /payment-requests (طريقة الدفع + الشهر + صورة الإيصال) — المبلغ من الباقة مش من الطالب
  S->>S: /student/payments — الحالة "قيد المراجعة"
  T->>API: /teacher/payments — GET /payment-requests (بس اللي في نطاقه)
  T->>API: GET /payment-requests/{id}/proof
  T->>API: POST /payment-requests/{id}/approve
  API->>API: قفل الصف (منع موافقتين) → status=approved + سجل مراجعة
  API->>API: Subscription (من أول الشهر لآخره)
  API->>API: Entitlements من الباقة (تنتهي مع الاشتراك)
  API->>API: تسجيل تلقائي في المقررات + إشعار للطالب
  S->>S: /student/subscriptions + /student/courses يفتحوا
```

**مين يوافق؟**

| المراجع | يقدر يوافق على |
|---|---|
| المدرس (`own`) | الباقات اللي بتغطي مقرر من مقرراته + الباقات العامة اللي مش مربوطة بمقرر |
| المساعد (`assigned`) | نفس اللي عند المدرسين اللي فوّضوه من لوحة "مراجعو المدفوعات" في `/teacher/payments` (`/me/payment-reviewers`) |
| دور مخصص بنطاق `tenant` | كله |
| المالك / مدير المركز / المالية | **عرض بس** |
| السوبر أدمن | **ولا حاجة** (`403 ACADEMY_REVIEWS_PACKAGES`) |

**الطالب يقدر يفتح مقرر/درس/امتحان/حصة مباشرة؟** (`ContentAccessPolicy`)

```mermaid
flowchart TD
  Q[طلب فتح درس] --> P{"درس معاينة مجانية؟"}
  P -- أيوه --> OK[يفتح]
  P -- لأ --> C{"المقرر منشور؟"}
  C -- لأ --> NO[مقفول]
  C -- أيوه --> F{"المقرر مجاني؟"}
  F -- أيوه --> E1{"مسجّل فيه؟"} -->|أيوه| OK
  F -- لأ --> E2{"مسجّل فيه؟"}
  E2 -- أيوه --> OK
  E2 -- لأ --> EN{"عنده استحقاق ساري يغطي المقرر؟"}
  EN -- أيوه --> OK
  EN -- لأ --> NO
```

- الكادر: المقرر لازم يكون في نطاقه (own / assigned / branch / tenant).
- الامتحان: نفس قاعدة المقرر + لو الامتحان طالب استحقاق `EXAM_ACCESS` + **شرط الحضور** لو المؤسسة حاطة حد أدنى (OD-35، `ExamAttendanceGate`).
- الحصة المباشرة: لو مربوطة بمقرر → قاعدة المقرر؛ لو مربوطة بحصة شعبة → طلاب الشعبة دي بس؛ مش مربوطة بحاجة → مقفولة.
- الطالب الـ `offline` (OD-32): مفيش فيديوهات ولا امتحانات أونلاين.

**بديل يدوي:** من `/admin/users/[id]` الأدمن/المالية يقدروا يمنحوا أو يسحبوا استحقاق (`POST /students/{id}/entitlements`، `POST /entitlements/{id}/revoke`) — مسجّل في التدقيق.

## W5. المحتوى الأونلاين: من بناء المقرر للمشاهدة

```mermaid
flowchart LR
  subgraph Teacher["المدرس — /teacher/courses/[id]"]
    C1["POST /courses"] --> C2["POST /courses/{id}/modules"]
    C2 --> C3["POST /courses/{id}/lessons"]
    C3 --> C4["رفع فيديو: POST /media/uploads (resumable إلى Google Drive)"]
    C3 --> C5["مرفقات: POST /lessons/{id}/materials"]
    C4 --> C6["POST /lessons/{id}/publish + POST /courses/{id}/publish"]
  end
  subgraph Student["الطالب"]
    S1["/student/courses — GET /courses + GET /me/progress"] --> S2["/student/courses/[id] — GET /courses/{id}/outline"]
    S2 --> S3["/student/courses/[id]/lessons/[lessonId]\nGET /media/{id}/embed (بعد فحص الوصول)"]
    S3 --> S4["POST /lessons/{id}/events (نبضات المشاهدة) → ProgressAggregator"]
    S4 --> S5["POST /lessons/{id}/complete"]
  end
  C6 --> S1
  S4 --> T2["المدرس: GET /courses/{id}/progress"]
```

- الفيديو بيترفع على Drive المؤسسة (ADR-008) أو حوض التخزين بتاع المنصة (ADR-009، `/platform/storage`).
- المساعدين يتسندوا لمقرر من تبويب المساعدين: `POST /courses/{id}/assistants`.

## W6. الأوفلاين: شعبة ← حصة ← حضور QR ← واجب ودرجات ورقية

```mermaid
sequenceDiagram
  actor T as المدرس/الأدمن
  actor AS as المساعد
  actor S as الطالب
  participant API as API
  T->>API: /admin/branches — فروع + قاعات
  T->>API: /teacher/classes — POST /classes
  T->>API: /teacher/classes/[id] — POST /classes/{id}/students (تسكين)
  T->>API: POST /classes/{id}/assistants (إسناد مساعد)
  T->>API: POST /classes/{classId}/sessions (جدولة حصة في قاعة)
  S->>API: /student/card — GET /me/attendance-qr (QR موقّع قصير العمر، بيتجدد)
  AS->>API: /staff/attendance/scan — الحصص بتاعة النهارده
  AS->>API: /staff/attendance/scan/[sessionId] — POST /sessions/{id}/attendance/scan
  AS->>API: يدوي: POST /sessions/{id}/attendance — تصحيح: PUT /attendance-records/{id}
  AS->>API: POST /sessions/{id}/end
  AS->>API: /staff/sessions/[id] — واجب أوفلاين POST /sessions/{id}/homework-checks/bulk
  AS->>API: امتحان ورقي POST /classes/{id}/offline-assessments → POST /offline-assessments/{id}/scores
  S->>S: /student/attendance + /student/grades
```

- اتجاه الـ QR (OD-4): **المساعد بيمسح بطاقة الطالب**، مش الطالب بيمسح كود الحصة.
- لو المتصفح مافيهوش `BarcodeDetector` بيتحمّل `@zxing/browser` (OD-29).

## W7. الأكواد والأجهزة والسعة

المصدر: `CredentialController`، `CredentialLifecycleService`، `TenantCapacityService`، OD-38.

```mermaid
flowchart TD
  I["الكادر: /teacher/credentials\nPOST /credentials"] --> CAP{"في مقعد فاضي؟\nassertCanIssueCode"}
  CAP -- لأ --> REQ["W9: طلب سعة"]
  CAP -- أيوه --> P["كود pending (كوبون + secret)"]
  P --> L["الطالب يدخل بالكوبون (W2)\n→ active + ربط الجهاز"]
  L --> D{"غيّر جهازه؟"}
  D -- أيوه --> RR["الطالب: /student/profile\nPOST /credentials/{id}/request-replacement"]
  RR --> RD["الكادر: POST /credentials/{id}/replace-device\n(فك ربط القديم، مفيش مقعد زيادة)"]
  D -- جهاز تاني في نفس الوقت --> X["كود إضافي = مقعد إضافي"]
  REV["POST /credentials/{id}/revoke"] --> FREE["المقعد يرجع"]
```

**المقاعد المستخدمة** = لكل طالب: عدد أكواده الحية (pending/active)، وعلى الأقل 1. يعني الطالب نفسه بياخد مقعد حتى لو مالوش كود.

## W8. الامتحانات والواجبات الأونلاين

```mermaid
sequenceDiagram
  actor T as المدرس
  actor S as الطالب
  participant API as API
  T->>API: /teacher/exams — POST /courses/{id}/exams
  T->>API: /teacher/courses/[id]/exams/[examId]/builder — أسئلة، أو استيراد من بنك أسئلة
  T->>API: POST /courses/{id}/exams/{id}/publish
  S->>API: /student/exams → /exam/[courseId]/[examId] (شاشة مقفولة)
  API->>API: canAttemptExam: وصول المقرر + الحضور (OD-35)
  S->>API: POST .../start → answers → heartbeat → integrity-events → submit
  API->>API: تصحيح تلقائي للموضوعي
  T->>API: /teacher/grading — GET /grading/pending → POST .../attempts/{id}/grade
  T->>API: POST .../publish-grades (أو /grading/publish-bulk)
  T->>API: نماذج الإجابة: POST .../model-answers/release (أو auto-release)
  S->>S: /student/courses/[id]/exams/[examId]/results + /student/grades + /student/model-answers/...
```

الواجبات نفس الفكرة: `/teacher/assignments` → أسئلة → الطالب يحل من `/student/assignments` أو `/student/courses/[id]/assignments/[assignmentId]` (نص/ملف) → `/teacher/grading` → `publish-grades`.

## W9. السعة: المؤسسة تطلب مقاعد، المنصة توافق

المصدر: `CapacityController`، `PlatformCapacityController`، OD-38/39، ADR-006.

```mermaid
sequenceDiagram
  actor A as المالك
  actor SA as السوبر أدمن
  A->>A: /admin/capacity — GET /tenant/capacity (مستخدم / الحصة)
  A->>A: POST /tenant/capacity-requests (عدد المقاعد + المبلغ + إيصال) — طلب واحد معلّق بس
  SA->>SA: /platform/capacity — GET /platform/capacity/requests + proof
  SA->>SA: POST /platform/capacity/requests/{id}/approve (يقدر يدّي عدد غير المطلوب)
  A->>A: الحصة زادت
```

السوبر أدمن كمان يقدر يحدد حصة مؤسسة مباشرة (`PUT /platform/capacity/tenants/{id}`) والافتراضي للمؤسسات الجديدة (`PUT /platform/capacity/default`). **دي الفلوس الوحيدة اللي المنصة بتاخدها** (OD-39).

## W10. ولي الأمر

```mermaid
flowchart LR
  A["الكادر بيربط: POST /parents/{id}/children\n(أو تلقائي مع إنشاء الطالب/الموافقة على تسجيله)"] --> B["ولي الأمر يدخل → /parent/dashboard"]
  B --> C["GET /me/children"]
  C --> D["لكل ابن: GET /students/{id}/dashboard (analytics)\nGET /students/{id}/grades\nGET /students/{id}/subscriptions"]
  D --> E["/parent/children/[id] — درجات وتفاصيل"]
  D --> F["/parent/reports — تقارير"]
```

كل الـ API بتاعته بنطاق `linked`: يشوف عياله المربوطين بس. الإشعارات بتروح للطالب و/أو ولي الأمر حسب الحدث (OD-33)؛ قناة واتساب جاهزة ورا adapter ومستنية بيانات Meta.

## W11. الإعلانات (OD-37)

`/teacher/announcements` (لازم `notifications.send`):
1. `GET /announcements/options` — الجمهور المتاح (كل الطلاب، مقرر، شعبة، صف، طلاب بعينهم، + أولياء أمورهم). المدرس بنطاق `own` بيشوف مقرراته بس.
2. `POST /announcements/preview` → عدد المستلمين.
3. `POST /announcements` — التكرار `once`/`persistent`، العرض `bell`/`banner`/`modal`.
4. الطالب/ولي الأمر: `GET /me/announcements` في كل صفحة → `seen` / `dismiss`.
5. المرسل: `GET /announcements/{id}/recipients` (مين شاف ومين قفل) و `withdraw`.

## W12. الدعم الفني: السوبر أدمن يدخل مؤسسة

```mermaid
sequenceDiagram
  actor SA as السوبر أدمن
  participant PL as /platform/support-sessions
  participant API as API
  participant TW as /login (المؤسسة)
  SA->>PL: يختار المؤسسة + سبب
  PL->>API: POST /platform/support-sessions → كود مرة واحدة (64 حرف)
  SA->>TW: يفتح المؤسسة بالكود
  TW->>API: POST /auth/support/exchange (الكود يتحرق بعد أول استخدام)
  API-->>TW: support_token بمدة انتهاء
  TW->>TW: بانر "جلسة دعم" فوق كل صفحة + كل حاجة متسجّلة
  SA->>API: POST /platform/support-sessions/{id}/end
```

## W13. صفحة الأكاديمية العامة والدليل

- المالك يعدّل من `/admin/landing`: مسودة `PUT /tenant/landing/draft` → معاينة `preview-token` → نشر `POST /tenant/landing/publish` (5 قوالب + 4 ألوان، ADR-007).
- الزوار: `/a/{slug}` و `/a/{slug}/courses` و `/a/{slug}/teachers` ← `GET /public/academy/*` (بالـ slug).
- الدليل العام `/teachers` و `/academies`: المدرس بيظهر لو فعّل ملفه العام من `/teacher/profile`، والأكاديمية لو فعّلت المفتاح من `/admin/landing` أو السوبر أدمن فعّله (OD-40، OD-72).

## W14. التحليلات والتقارير

- `/teacher/analytics`: `GET /analytics/at-risk` + داشبورد طالب `GET /students/{id}/dashboard` (+ refresh).
- `/admin/reports` و `/teacher/reports` (نفس المكوّن `staff-reports-page`): `POST /reports` → `GET /reports/{id}` → `download`/`file`.
- الطالب `/student/grades` وولي الأمر بيقروا نفس داشبورد الطالب بنطاقهم.

---

## خريطة "مين بيأثر على مين" بين الموديولات

```mermaid
flowchart LR
  ID["Identity\n(users, students, parents, staff)"] --> CAP["Capacity\n(مقاعد)"]
  CR["Credentials\n(أكواد/أجهزة)"] --> CAP
  CR --> AUTH["Login / Auth"]
  BIL["Billing\n(باقات → دفع → اشتراك → استحقاق)"] --> ACC["ContentAccessPolicy"]
  ENR["Enrollment"] --> ACC
  ACC --> ED["Education\n(مقررات/دروس/وسائط)"]
  ACC --> AS["Assessment\n(امتحانات/واجبات)"]
  ACC --> MT["Meetings"]
  ATT["Attendance\n(حصص/QR)"] --> GATE["ExamAttendanceGate (OD-35)"]
  GATE --> AS
  BIL -->|موافقة = تسجيل تلقائي| ENR
  AS --> AN["Analytics / Reports"]
  ATT --> AN
  ED -->|events / progress| AN
  AN --> PAR["Parent portal"]
  NOTIF["Notifications / Announcements"] --> PAR
  PLAT["Platform console"] -->|modules / services| ALL["كل الـ routes (tenant.module)"]
  PLAT -->|quota| CAP
  PLAT -->|support code| AUTH
```
