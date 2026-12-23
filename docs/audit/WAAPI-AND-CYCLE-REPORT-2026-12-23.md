# تقرير التحديثات الشامل — تكامل WAAPI، دورة المعلم والطالب، الفيديو المحمي، واللهجات (2026-12-23)

## 1. تكامل WAAPI الكامل (المنصة + المؤسسات + المدرسين + الطلاب — بدون Webhooks)
- **إعدادات المنصة المشتركة (Super Admin) والـ Fallback التلقائي:**
  - `apps/api/config/services.php` — إضافة قراءة اختيارية لـ `WAAPI_AUTH_KEY` و`WAAPI_APP_KEY`.
  - `apps/api/app/Models/PlatformSetting.php` — إضافة ثوابت `WAAPI_ENABLED` و`WAAPI_BASE_URL` و`WAAPI_AUTH_KEY` و`WAAPI_APP_KEY`.
  - `apps/api/app/Domain/Integrations/Waapi/PlatformWaapiSettingsService.php` — حفظ المفاتيح مشفرة بـ `Crypt::encryptString`، قناع العرض (بدون إرجاع نص صريح)، حماية SSRF، تفعيل تلقائي بمجرد حفظ `auth_key`.
  - `apps/api/app/Domain/Integrations/Waapi/WaapiSettingsService.php` — استخدام حساب المنصة تلقائياً لأي أكاديمية أو معلم لم يضف مفاتيحه الخاصة (`using_platform_account`, `effective_enabled`).
- **واجهات وEndpoints السوبر أدمن لإدارة WAAPI وإرسال الرسائل للمؤسسات والمدرسين:**
  - `apps/api/app/Http/Controllers/Api/Platform/PlatformWaapiController.php`
  - مسارات `apps/api/routes/api.php`: `GET/PUT/DELETE /platform/waapi/settings`، `GET /platform/waapi/devices`، `GET /platform/waapi/recipients`، `POST /platform/waapi/messages/send`.
  - `apps/web/src/app/platform/waapi/page.tsx` + `apps/web/src/lib/platform-api.ts` + `apps/web/src/config/navigation-registry.ts` — 3 تبويبات واضحة: إعدادات حساب المنصة، إرسال للمؤسسات، إرسال للمدرسين أو رقم مباشر.
- **إرسال رسائل وأكواد الدخول من المدرس للطالب:**
  - `apps/api/app/Http/Controllers/Api/Communication/StudentWhatsAppController.php` — `POST /students/{studentId}/whatsapp` و`POST /students/whatsapp/bulk` مع التحقق من نطاق الصلاحيات `ScopeResolver` ومنع حفظ `credential_code` أو `plain_text_secret` في `WhatsAppMessageLog`.
  - `apps/web/src/app/teacher/credentials/page.tsx` + `apps/web/src/features/credentials/components/credentials-modals.tsx` — زر «إرسال الكود للطالب على واتساب» بعد إصدار الكود مباشرة.
  - `apps/web/src/app/teacher/students/page.tsx` — قسم «إرسال رسالة واتساب للطالب» داخل تفاصيل الطالب.
- **تحسينات WAAPI الأساسية للمؤسسة:**
  - `apps/api/app/Domain/Integrations/Waapi/WaapiClient.php` — `normalizePhone()` لتحويل الأرقام السعودية (`05...` ← `9665...`) والمصرية (`010/011/012/015...` ← `201...`) والدولية.
  - `apps/api/app/Domain/Communication/Channels/MessagingManager.php` + `WaapiMessagingChannel.php` + `apps/api/app/Jobs/SendWhatsAppMessage.php` + `apps/api/app/Domain/Communication/FanOut/ChannelDispatcher.php` — إرسال نص عربي واضح (`type: 'text'`) لجميع التنبيهات بما فيها أحداث المدرسين/الموظفين بدون الحاجة إلى Meta Cloud API.
  - `apps/web/src/app/admin/waapi/page.tsx` + `apps/web/src/lib/admin-api.ts` — تبسيط الصفحة إلى 3 تبويبات فقط وإصلاح `adminApi.getStaff()` وإظهار شارة حساب المنصة المشترك.
- **توثيق OpenAPI والاختبارات:**
  - تم تشغيل `php scripts/generate-openapi.php` وتحديث `docs/backend/openapi.yaml` (**353** مسار).
  - إنشاء وتوسيع `apps/api/tests/Feature/WaapiIntegrationTest.php`.

## 2. دعم YouTube وVimeo ومشغل الفيديو المحمي
- إنشاء `apps/api/app/Domain/Integrations/Media/YouTubeVideoProvider.php` وتسجيله في `VideoProviderManager.php` و`MediaController.php`، وتحديث `VimeoVideoProvider.php` بمعاملات الخصوصية (`dnt=1&title=0&byline=0&portrait=0`).
- تحديث `apps/web/src/features/google-drive/components/drive-video-form.tsx` و`apps/web/src/lib/integration-api.ts` و`apps/web/src/app/teacher/media/page.tsx` لدعم روابط YouTube وVimeo وGoogle Drive تلقائياً.
- تحديث `apps/web/src/app/student/courses/[id]/lessons/[lessonId]/page.tsx`:
  - **المحتوى المدفوع / داخل الاشتراك:** تعطيل كليك يمين، منع `nodownload`/`noplaybackrate`/PiP، حجب اختصارات `PrintScreen`/`F12`/`Ctrl+S/U/P`/`DevTools`، إخفاء وتغبيش الفيديو عند فقدان التركيز أو تغيير التاب أو الطباعة، مع علامة مائية متحركة كل 6 ثوانٍ تعرض اسم الطالب وكوده ورقمه/إيميله.
  - **المحتوى المجاني / خارج الاشتراك (`is_free_preview` أو `course.is_free`):** بدون علامة مائية أو قيود تصوير، مع زر «مشاركة الفيديو».
  - **ملاحظة تقنية:** لا يستطيع أي متصفح ويب منع برامج تسجيل الشاشة على مستوى نظام التشغيل أو التصوير بكاميرا خارجية بنسبة 100% بدون DRM أصلي/تطبيقات محمية.

## 3. إصلاحات دورة المعلم والطالبين وتوسيع رفع الملفات وتبديل اللهجة بالـ IP
- `apps/api/app/Http/Controllers/Api/Assessment/AssignmentController.php` + `apps/web/src/app/student/courses/[id]/assignments/[assignmentId]/page.tsx` — إخفاء الواجبات `draft`/`archived` ومنع تسليمها، وإخفاء `score`/`feedback` حتى نشر الدرجات.
- `apps/api/app/Http/Controllers/Api/Assessment/ExamController.php` — تحديث `total_points` بعد كل سؤال جديد، وإرجاع `split_sessions` و`window_closes_at` في `start()`.
- `apps/api/app/Http/Controllers/Api/Education/LessonMaterialController.php` + `apps/web/src/app/teacher/courses/[id]/page.tsx` — توسيع الصيغ المسموحة حتى 100MB (مستندات، صور، أرشيفات، صوت، فيديو) مع منع الملفات التنفيذية الخطرة.
- `apps/api/app/Support/Dialect.php` + `ResolveDialect.php` + `apps/web/src/lib/dialect.ts` + `dialect-context.tsx` — كشف الدولة عبر الـ IP (`EG` ← مصري، غير ذلك ← سعودي) في الباك إند والواجهة.
- اختبارات: `apps/api/tests/Feature/StudentCycleAndDialectTest.php` و`apps/web/tests/dialect.test.ts`.

## 4. حالة التحقق الإجباري لرسالة واتساب عند تسجيل الطالب
- **الوضع الحالي في الكود:** غير مفعّل وغير مبني حالياً — تسجيل الطلاب يعتمد على تأكيد الإيميل (`email_verification_required`)، ومفتاح `whatsapp_opt_in` خاص بأولياء الأمور فقط، و`IDENTITY_ENABLED` مغلق (`false`).
- **الخيارات:**
  - بدون Webhook: رابط `wa.me` يرسل فيه الطالب كوده لفتح الشات + تأكيد يدوي من الإدارة.
  - بتحقق تلقائي فوري: إضافة نقطة استقبال Webhook خفيفة من WAAPI (`POST /api/v1/integrations/webhooks/waapi`) تطابق الكود والرقم وتفعّل حساب الطالب تلقائياً.

## 5. ما تم التحقق منه فعلياً
- `php -l` على جميع ملفات PHP الجديدة والمعدلة: 0 أخطاء.
- `php scripts/generate-openapi.php`: تم توليد 353 مسار.
- `apps/web`: تشغيل `npm test` و`tsc --noEmit` و`npm run lint:design` و`npm run build`.
- ملاحظة: اختبارات PHPUnit (`WaapiIntegrationTest` و`StudentCycleAndDialectTest`) تحتاج بيئة بها PostgreSQL و`pdo_pgsql` (غير مشغلة محلياً على Windows).
