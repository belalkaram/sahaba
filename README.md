# سحابة · Sahaba

منصة سحابية **متعددة المستأجرين** لإدارة التعليم والتعلّم (LMS)، تخدم المدرّس المستقل والمدرسة أو المركز وصانع المحتوى من نظام واحد، وكل جهة ببياناتها المعزولة وهويتها وصفحتها.

الواجهة عربية بالكامل (RTL).

> **حالة المشروع:** ضمن **برنامج الاستعادة (Recovery Program)**، وتصنيفه الرسمي حاليًا `NOT PRODUCTION READY`. التفاصيل في [متتبّع التقدم](prompts/recovery/03-PROGRESS-TRACKER.md).

---

## لمن المنصة

| نوع الحساب | الاستخدام |
|---|---|
| **مؤسسة تعليمية** (مدرسة، مركز، أكاديمية) | فروع، موظفون بصلاحيات، فصول، حضور، مالية، أولياء أمور |
| **مدرّس مستقل** | كورسات، طلاب، باقات، حصص واختبارات |
| **صانع محتوى** | كورسات مسجّلة وصفحة عامة وتسجيل ذاتي للمتعلّمين |

## البوابات

| البوابة | المسار | أهم ما فيها |
|---|---|---|
| مشرف المنصة | `/platform` | المؤسسات، طلبات الانضمام، خطط الاشتراك وفوترة المنصة، الصحة والإعدادات |
| إدارة المؤسسة | `/admin` | المستخدمون والأدوار، الفروع، الباقات وإعدادات الدفع، صفحة الهبوط، التقارير، سجل التدقيق |
| المدرّس | `/teacher` | الكورسات والدروس، الفصول والجلسات، الاختبارات والواجبات والتصحيح، التسجيلات والمدفوعات |
| الموظف / المساعد | `/staff` | المهام حسب صلاحيات الدور |
| الطالب | `/student` | الكورسات، الاختبارات، الواجبات، الدرجات، الحضور، البطاقة، الاشتراكات والأقساط |
| ولي الأمر | `/parent` | متابعة الأبناء وتقاريرهم |
| العامة | `/` | صفحات الأكاديميات والمدرّسين، التسعير، تسجيل الأكاديمية والطالب |

## المزايا

**التعليم والتقييم**
- كورسات ووحدات ودروس، ووسائط على Google Drive
- اختبارات بمنشئ أسئلة، واجبات، تصحيح ودرجات، وإجابات نموذجية
- فصول وجلسات حضورية، ولقاءات أونلاين برابط يضيفه المدرّس
- حضور بمسح QR بالكاميرا، وبطاقة طالب

**المالية**
- باقات واشتراكات وأقساط
- دفع بإرفاق إيصال التحويل ثم مراجعته واعتماده
- فوترة المنصة للمؤسسات حسب الخطة

**الحسابات والأمان**
- عزل بيانات كل مؤسسة في schema مستقل داخل PostgreSQL
- أدوار وصلاحيات ونطاقات تُفرض في الـ API
- تأكيد الإيميل برمز عند التسجيل، واستعادة كلمة المرور
- تنبيه بالدخول من جهاز جديد، وأكواد دخول وربط أجهزة
- سجل تدقيق، ودخول دعم فني مؤقت ومسجَّل

**التواصل**
- إشعارات داخل المنصة وبالإيميل (ترحيب، طلبات التسجيل، الدفع، تذكير الأقساط والحصص والاختبارات)
- إعدادات إشعارات لكل مستخدم، وقوالب واتساب عبر بوابة خارجية عند ربطها

## التقنيات

| الطبقة | المستخدم |
|---|---|
| API | PHP 8.3+ · Laravel 13 |
| Web | Next.js 16 · React 19 · TypeScript · Tailwind CSS 4 |
| قاعدة البيانات | PostgreSQL (schema لكل مستأجر) |
| الطوابير والكاش | قاعدة البيانات محليًا، وRedis في الإنتاج |
| الاختبارات | PHPUnit · Node test runner · Playwright + axe |
| CI/CD | GitHub Actions |

## هيكل المشروع

```text
apps/
  api/             Laravel API  (app/Domain: منطق كل مجال)
  web/             واجهة Next.js
docs/              المواصفات والمعمارية والقرارات (ADRs)
infrastructure/    دليل التشغيل وإعدادات Docker وNginx
prompts/recovery/  برنامج الاستعادة وحالة المهام
scripts/           بوابة الإصدار وأدوات مساعدة
```

---

## التشغيل محليًا

### المتطلبات

- PHP 8.3 أو أحدث (CI يستخدم 8.4) مع الإضافة `pdo_pgsql`
- Composer 2
- Node.js 22 وnpm
- PostgreSQL 16، أو Docker لتشغيله من `docker-compose.yml`
- Redis اختياري محليًا

### 1. قاعدة البيانات

```bash
docker compose up -d postgres
```

### 2. الـ API

```bash
cd apps/api
composer install
cp .env.example .env
php artisan key:generate
```

عدّل قسم قاعدة البيانات في `apps/api/.env`، واترك `DB_URL` فارغًا:

```dotenv
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=lms
DB_USERNAME=lms
DB_PASSWORD=lms
DB_SSLMODE=prefer
```

القيم أعلاه تطابق حاوية Docker المحلية فقط. بعدها:

```bash
php artisan lms:db:check
php artisan migrate
php artisan lms:migrate-tenants
php artisan db:seed
php artisan serve
```

### 3. الواجهة

```bash
cd apps/web
npm ci
cp .env.example .env.local
npm run dev
```

الواجهة على `http://localhost:3000` والـ API على `http://localhost:8000/api/v1`.

### 4. العمليات الخلفية

كل أمر في نافذة مستقلة من داخل `apps/api`:

```bash
php artisan queue:work      # الإيميلات والإشعارات والتقارير
php artisan schedule:work   # التذكيرات والمهام المجدولة
```

### بيانات التجربة

`php artisan db:seed` ينشئ أكاديمية تجريبية برمز الحساب `almustaqbal` بمستخدمين لكل دور. بيانات الدخول في [DatabaseSeeder.php](apps/api/database/seeders/DatabaseSeeder.php). **للتطوير المحلي فقط.**

لإنشاء مشرف منصة (الأمر يقبل الإيميل وكلمة المرور كمعاملات):

```bash
php artisan platform:admin
```

### الإيميل

محليًا `MAIL_MAILER=log`، فتظهر الرسائل ورموز التحقق في `apps/api/storage/logs/laravel.log`. للإرسال الفعلي:

```dotenv
MAIL_MAILER=smtp
MAIL_SCHEME=smtp          # smtp أو smtps فقط
MAIL_HOST=
MAIL_PORT=587
MAIL_USERNAME=
MAIL_PASSWORD=
MAIL_FROM_ADDRESS=
WEB_APP_URL=http://localhost:3000
```

`EMAIL_VERIFICATION_REQUIRED=false` يوقف طلب رمز التأكيد عند التسجيل.

---

## الاختبارات والفحوصات

اختبارات الـ API تحتاج قاعدة بيانات منفصلة اسمها `lms_test`:

```bash
docker compose exec postgres createdb -U lms lms_test
```

```bash
cd apps/api && php artisan test
```

```bash
cd apps/web && npm test && npm run lint && npm run lint:design && npm run build
```

```bash
cd apps/web && npx playwright test   # يحتاج الـ API والواجهة شغالين
```

```bash
node scripts/release-gate.mjs        # كل البوابات مرة واحدة
```

## النشر

**كل دمج في `main` يذهب للإنتاج:** يشتغل `CI / CD` أولًا، وإذا نجح يشتغل [سير النشر](.github/workflows/deploy.yml).

متطلبات السيرفر:
- `queue:work` دائم
- `schedule:run` كل دقيقة في cron
- Redis للكاش والطوابير
- إعدادات SMTP و`WEB_APP_URL`
- `php artisan lms:config:check` بدون أي `FAIL`

المرجع: [RUNBOOK](infrastructure/RUNBOOK.md) و[قائمة ربط الإنتاج](docs/infrastructure/PRODUCTION-CONNECT-CHECKLIST.md).

## طريقة العمل

- لا دفع مباشر على `main`؛ كل شخص على فرعه ثم Pull Request. التفاصيل في [git-workflow](docs/project-management/git-workflow.md).
- قبل أي تعديل اقرأ [AGENTS.md](AGENTS.md) و[CLAUDE.md](CLAUDE.md).
- أي تغيير في السلوك يُحدَّث معه التوثيق و[سجل التغييرات](docs/project-management/changelog.md).

## التوثيق

| المرجع | المحتوى |
|---|---|
| [فهرس التوثيق](docs/00-INDEX.md) | نقطة البداية |
| [المواصفة الرئيسية](docs/master/MASTER-SPECIFICATION.md) | ما يجب أن تقدمه المنصة |
| [خريطة النظام](docs/system-map/README.md) | الأدوار والصفحات ومسارات العمل |
| [القرارات المعمارية](docs/decisions/) | ADRs |
