# 04 — الحاجات اللي مش مربوطة أو متعارضة

اتلقت وأنا بعمل الخريطة دي (2026-12-02) من **قراءة الكود**.

> **تحديث 2026-12-02:** G-1..G-10 اتصلحوا في نفس اليوم (التفاصيل والاختبارات في [05-fix-plan.md](05-fix-plan.md)). G-11 مؤجَّل للمرحلة P7. G-12 اتصلحت (F7). G-11: اتبنت (مقفولة بـ `IDENTITY_ENABLED=false`)، التفاصيل في ADR-003. G-13 جديدة.

الجدول تحت هو الوصف الأصلي قبل الإصلاح. الترتيب حسب الخطورة.
"اتأكدت" = اتحسبت أو اتشافت في الكود مباشرة؛ مفيش منهم اتجرّب في المتصفح.

| # | الخطورة | المشكلة | الدليل | الأثر |
|---|---|---|---|---|
| G-1 | **عالية** | **أي مؤسسة بتتعمل بـ services بيتقفل عندها موديول `assessment` و `parents`.** `tenant_profiles.services.*.modules` فيها أسماء (`assessments` بالجمع، `courses`، `attendance`…) مش هي أسماء الـ modules في `authorization.modules` (`assessment` مفرد). `TenantProvisioningService` بيكتب صف لكل module في `authorization.modules`، واللي مش في القائمة بيتكتب `enabled=false`. | `config/tenant_profiles.php`، `TenantProvisioningService.php:107-131`، `Tenant::hasFeature`. اتحسبت بـ tinker: حتى مع online+offline، المقفول = `assessment, parents`. | مؤسسة سجّلت من `/register-school`: الامتحانات والواجبات والتصحيح والدرجات بترجع `403 MODULE_DISABLED` وبتختفي من القائمة، لحد ما السوبر أدمن يفتحها يدويًا. الديمو غالبًا مش متأثر لأنه مش بيمرّر services. |
| G-2 | **عالية** | **المدرس المنفرد مش قادر يوافق على مدفوعات باقاته.** بعد PAY-REV-2 اللي بيوافق هو `teacher`/`assistant`. المدرس المنفرد دوره `owner` بس، و`owner` مالوش `payments.approve`/`reject`، ونوع `individual_teacher` مفيهوش دور `teacher` أصلًا. | `config/authorization.php` (أدوار owner و teacher)، `tenant_profiles.types.individual_teacher.roles`، `TenantProvisioningService.php:161`، `PaymentReviewScope::canReview` | الطالب يدفع ومحدش في المؤسسة يقدر يوافق (المنصة كمان بترفض). الفلوس متعطّلة عند كل مدرس منفرد. |
| G-3 | متوسطة | **دور `finance` مش بيوصل للباقات.** عنده `packages.create/manage` بس الـ experience بتاعه `staff`، وصفحة `/admin/packages` محمية بـ `ExperienceGuard allow="admin"` وعنصرها في القائمة `experience: 'admin'` بس. وكمان بعد PAY-REV-2 مالوش موافقة على المدفوعات. | `navigation-registry.ts` (admin-packages)، `admin/layout.tsx`، `AuthPayloadBuilder` §7 | المالية عمليًا: يشوف المدفوعات والطلاب والتقارير بس. محتاج قرار: إيه شغلة دور المالية دلوقتي؟ |
| G-4 | متوسطة | **مدير الفرع بيتحول لبوابة المؤسسة كلها.** عنده `users.view` (نطاق فرع) والقاعدة بتقول أي صلاحية `users.*` = admin. بيشوف `/admin` ولوحة المؤسسة اللي بتنادي APIs على مستوى المؤسسة. الباك إند بيقصّ بالنطاق، بس التجربة بتبان كأنه مالك. | `AuthPayloadBuilder.php:115-131` | مش تسريب داتا (الـ API بيقصّ)، بس كروت فاضية/403 جوه لوحة الأدمن. |
| G-5 | متوسطة | **`/platform/payments` فيها أزرار موافقة/رفض مش هتشتغل أبدًا.** مدفوعات الباقات مرفوضة للمنصة (`ACADEMY_REVIEWS_PACKAGES`)، ورسوم الطالب للمنصة اتلغت (PLAT-FEE-1). | `PlatformPaymentController.php:211-214`، `platform/payments/page.tsx` | الصفحة المفروض تبقى عرض وتقارير بس. |
| G-6 | متوسطة | **OD-26 مش متنفذ:** المؤسسة المفروض تبقى lead يراجعه فريق المنصة، والكود بيفعّلها على طول زي المدرس المنفرد. | `SchoolRegistrationController.php:111`، التراكر P2 = TODO | أي حد يقدر يعمل مؤسسة كاملة من غير مراجعة. |
| G-7 | متوسطة | **موديول `parents` مش مربوط بحاجة.** مفيش `tenant.module:parents` على أي route، وعناصر قائمة ولي الأمر مالهاش `module`. فقفل/فتح "بوابة أولياء الأمور" من الكونسول مالوش أي أثر. | `routes/api.php`، `navigation-registry.ts` | زرار في الكونسول بيكدب. |
| G-8 | منخفضة | **صفحات `/staff/*` من غير layout.** مفيش `app/staff/layout.tsx`، فشاشة المسح وتفاصيل الحصة مش جوه `ExperienceGuard` ولا `AppShell`. الحماية الوحيدة توكن `proxy.ts` + الباك إند. وكمان التسمية متلخبطة: OD-2/OD-8 بيقولوا `/staff` هو الأساس و`/teacher` يتحوّل له، والواقع العكس. | `apps/web/src/app/staff/` | طالب داخل يفتح `/staff/sessions/x` يشوف صفحة بدون قائمة ورسائل خطأ بدل 403 واضحة. |
| G-9 | منخفضة | **فلتر الـ services في القائمة ناقص.** `filterNavItems` بيقارن `item.module` بقوائم فيها `courses`/`attendance`… لكن عناصر القائمة بتستخدم `online`/`offline`/`assessment`. `assessment` و`billing` و`analytics` مش في أي قائمة، فمؤسسة offline بس بتشوف الامتحانات الأونلاين لو الموديول مفتوح. | `navigation-registry.ts:150-157` | نفس جذر G-1: أسماء modules مختلفة في 3 أماكن. |
| G-10 | منخفضة | **صلاحيات مش موجودة في الكتالوج متكتبة في القائمة:** `billing.view` (مدفوعات، باقات) و`roles.create` (الأدوار). مش بتعمل ضرر لأن معاها صلاحيات تانية، بس `PermissionCatalogIntegrityTest` مش بيفحص الواجهة. | `navigation-registry.ts` | تشويش. |
| G-12 | منخفضة | **فلتر الطالب الحضوري في القائمة مش شغّال.** `filterNavItems` بياخد `userMode` (OD-32) بس `app-shell` مش بيمرّره، فالطالب الحضوري بيشوف عناصر أونلاين. (اتلقت أثناء F1.) | `app-shell.tsx`، `navigation-registry.ts` | الباك إند بيمنع، فالنتيجة عناصر بترجع 403. **اتصلحت (F7):** الباك إند بيبعت `study_mode`. |
| G-13 | متوسطة | **ربط تلقائي قديم للطلاب بالإيميل/الموبايل.** `StudentUnifiedOverviewController` (M3-001) بيربط الطالب بصف `global_identities` لو الإيميل أو الموبايل اتطابق، وده بيخالف OD-25. اتلقت أثناء ADR-003. | `StudentUnifiedOverviewController.php`، `UserManagementService::resolveGlobalIdentity` | الربط جوه مؤسسة الطالب بس، بس لسه ربط بالتطابق. محتاج قرارك: يتحوّل لنظام الدعوة الجديد أو يتشال. **اتصلحت (قرار المالك 2026-12-02):** الربط بالتطابق اتشال من الكودين (إنشاء الطالب وشاشة «أكاديمياتي»)، والربط بين المؤسسات بقى بالدعوة + كود الواتساب بس (ADR-003). |
| G-11 | معلومة | **هوية الكادر الموحّدة (OD-25) مش متنفذة.** مدرس منفرد وفي نفس الوقت شغّال في مركز = حسابين ودخولين. | مفيش `global_staff_identities` في الكود | متوقع، بس مهم تعرفه. |

## الجذر المشترك

أغلب اللي فوق (G-1، G-7، G-9) سببه إن **"أسماء الموديولات" متعرّفة في 3 أماكن مختلفة** ومش متطابقة:

| المكان | الأسماء |
|---|---|
| `config/authorization.php` → `modules` (اللي الـ routes بتفحصه) | `core, online, offline, assessment, billing, credentials, analytics, parents` |
| `config/tenant_profiles.php` → `services.*.modules` (اللي التسجيل بيكتبه) | `courses, assessments, meetings, media, online, attendance, classes, sessions, offline, credentials, core, billing, analytics` |
| `navigation-registry.ts` → فلتر services | `courses, meetings, media, online` / `attendance, classes, sessions, offline, credentials` |

والتاني (G-2، G-3) سببه إن قرار PAY-REV-2 (المدرس هو اللي بيوافق) اتطبّق على أدوار المؤسسة، ومحدش راجع أثره على **المدرس المنفرد** و**دور المالية**.

## اقتراح ترتيب الإصلاح

1. **G-1 + G-9 + G-7** مع بعض: مصدر واحد لأسماء الـ modules، والـ services تتحول لأسماء `authorization.modules` الحقيقية (`online` → `online, assessment`…)، + migration تصلّح المؤسسات الموجودة، + test إن مؤسسة جديدة بـ online فيها `assessment` شغّال.
2. **G-2**: قرار من المالك — الأبسط: `owner` ياخد `payments.approve/reject` بنطاق `tenant` في `individual_teacher` بس، أو المدرس المنفرد ياخد دور `teacher` جنب `owner`.
3. **G-3 / G-4**: قرار: هل `finance` يبقى experience admin محدود؟ وهل `branch_manager` له لوحة خاصة؟
4. **G-5، G-6، G-8، G-10**: تنظيف.
