# خريطة النظام — مين بيعمل إيه، وإيه بينادي إيه

> **الحالة:** مرجع وصفي للكود كما هو في 2026-12-02 (فرع `belal`، بعد `2b446a1`). ده **مش ADR**: مفيش قرار جديد هنا. القرارات نفسها في `prompts/recovery/01-DECISIONS.md` (OD-1..OD-49) و `docs/decisions/ADR-*`.
> كل معلومة هنا مأخوذة من الكود، والمصدر مكتوب جنبها. لو الكود اتغيّر، الكود هو الصح وده اللي يتحدّث.

## الملفات

| الملف | فيه إيه |
|---|---|
| [01-roles-and-portals.md](01-roles-and-portals.md) | الأدوار الـ 8 + أدوار المنصة، إزاي النظام بيقرر "إنت مين" وبيوديك أنهي بوابة، مصفوفة الصلاحيات، والـ modules |
| [02-portal-pages.md](02-portal-pages.md) | كل بوابة صفحة صفحة: بيظهر فيها إيه، مين يفتحها، بتنادي أنهي API، وبتودّي على أنهي صفحة |
| [03-workflows.md](03-workflows.md) | الرحلات الكاملة من أولها لآخرها (تسجيل مؤسسة، تسجيل طالب، دفع ← اشتراك ← وصول للمحتوى، كود وجهاز، حضور QR، امتحان، ولي أمر، إعلانات، سعة، دعم فني) |
| [04-gaps.md](04-gaps.md) | الحاجات اللي **مش مربوطة** أو متعارضة لقيتها وأنا بعمل الخريطة، مع مكانها في الكود |

## الصورة الكبيرة في دقيقة

```mermaid
flowchart TB
  subgraph Public["الموقع العام (بدون دخول)"]
    L["/ ، /teachers ، /academies ، /pricing"]
    A["/a/{slug} صفحة الأكاديمية"]
    RS["/register-school تسجيل مؤسسة/مدرس"]
    RG["/register تسجيل طالب"]
    LG["/login"]
  end

  subgraph Platform["كونسول المنصة /platform (سوبر أدمن)"]
    PD["المؤسسات، السعة، التخزين، الدعم، الإعدادات"]
  end

  subgraph Tenant["داخل مؤسسة واحدة (tenant)"]
    AD["/admin — بوابة المؤسسة\n(owner, center_admin, branch_manager,\nالمدرس المنفرد)"]
    ST["/teacher — بوابة الكادر\n(teacher, assistant, finance)"]
    SU["/student — بوابة الطالب"]
    PA["/parent — بوابة ولي الأمر"]
  end

  RS -->|platform.auth| PD
  RG -->|طلب تسجيل| ST
  LG -->|"/auth/login → /auth/me → experience"| AD & ST & SU & PA
  PD -.->|"كود دعم مؤقت"| AD
```

**قاعدتين لازم تفتكرهم دايمًا:**

1. **في نظامين دخول منفصلين تمامًا.** المنصة (`platform_users` + `platform.auth`) ليها login خاص `/platform/login` وتوكن خاص. المؤسسة (`tenant users` + `tenant.auth`) ليها login تاني `/login` ولازم يتحدد فيه **أنهي مؤسسة** (slug). مفيش توكن بيعدّي بين الاتنين، والسوبر أدمن يدخل مؤسسة فقط عن طريق **جلسة دعم** مؤقتة ومسجّلة.
2. **الواجهة مش هي الحماية.** القائمة الجانبية والـ `ExperienceGuard` بيتحكموا في **اللي بيظهر**. اللي بيمنع فعلًا هو الباك إند: `tenant.module:<module>` على مجموعة routes، و `tenant.can:<permission>` على الـ route، وجوه الكنترولر/الـ Policy فحص النطاق (scope). يعني لو صفحة ظهرت غلط، الـ API هيرجع 403.

## إزاي الطلب الواحد بيمشي (من الضغطة للداتابيز)

```mermaid
sequenceDiagram
  participant B as المتصفح (Next.js)
  participant P as proxy.ts
  participant G as ExperienceGuard + Sidebar
  participant API as Laravel /api/v1
  participant DB as DB المؤسسة

  B->>P: فتح /teacher/payments
  P-->>B: مفيش cookie lms_auth_token؟ → /login?redirect=...
  B->>G: عنده توكن → /auth/me
  G-->>B: experience غلط؟ → صفحة 403 واضحة
  B->>API: GET /payment-requests  (Authorization + X-Tenant-Slug)
  API->>API: tenant (يحدد المؤسسة من الهيدر/الدومين ويفتح الـ DB بتاعها)
  API->>API: tenant.auth (التوكن تبع المؤسسة دي؟)
  API->>API: tenant.module:billing (الموديول شغّال؟ وإلا 403 MODULE_DISABLED)
  API->>API: tenant.can:... + فحص الـ scope جوه الكنترولر
  API->>DB: يجيب بس اللي في نطاقك (own / assigned / branch / tenant)
```

المصادر: `apps/web/src/proxy.ts`، `apps/web/src/components/guards/ExperienceGuard.tsx`، `apps/api/app/Tenancy/TenantResolver.php`، `apps/api/routes/api.php`.

## مصطلحات

| الكلمة | معناها هنا |
|---|---|
| **Tenant / مؤسسة** | أكاديمية أو مركز أو مدرسة أو مدرس منفرد. كل واحد ليه DB (schema) خاص — ADR-002 (postgres schema per tenant). |
| **Tenant type** | `individual_teacher` (مدرس منفرد) أو `organization` (+ `organization_kind`: center / academy / school / institute) — OD-23. |
| **Services** | `online` و/أو `offline` — OD-31. بيحددوا أنهي modules شغّالة. |
| **Module** | `core, online, offline, assessment, billing, credentials, analytics, parents` — `config/authorization.php`. السوبر أدمن بيشغّلها/يقفلها لكل مؤسسة. |
| **Role** | مجموعة صلاحيات. 8 أدوار نظام في كل مؤسسة، والمؤسسة تقدر تعمل أدوار مخصصة. |
| **Permission + Scope** | الصلاحية (`payments.approve`) ومعاها نطاق: `self` (نفسك) < `linked` (عيالك) < `own` (حاجاتك) < `assigned` (المسند لك) < `branch` (فرعك) < `tenant` (المؤسسة كلها). |
| **Persona** | نوع الحساب: `student` لو ليه ملف طالب، `parent` لو ليه ملف ولي أمر، غير كده `staff`. |
| **Experience** | البوابة اللي بتفتح: `admin` / `staff` / `student` / `parent`. بتتحسب في الباك إند (شوف 01). |
| **Payment ≠ Subscription ≠ Entitlement** | الدفع طلب بإيصال. الموافقة عليه بتعمل **اشتراك** (فترة)، والاشتراك بيدّي **استحقاقات** (مفاتيح وصول لمقرر/امتحان). الوصول للمحتوى بيتقرر من الاستحقاق + التسجيل، مش من الدفع. |
| **Credential / كود** | كود دخول للطالب (كوبون + secret) مربوط بجهاز واحد. كل كود حي = مقعد من سعة المؤسسة — OD-38. |
