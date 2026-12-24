# خريطة الوصول: الصفحات والمسارات (DAC-0)

- **التاريخ:** 2026-12-24
- **المصدر:** الكود نفسه: `route:list`، والمتحكمات، و`navigation-registry.ts`، واستدعاءات الويب الفعلية من كل صفحة.
- **النسخة الكاملة:** `access-map.json`. هذا الملف ملخص لها، وعند الاختلاف يُعتمد JSON.
- **الحالة:** للمراجعة. البنود غير المؤكدة مذكورة في القسم 5.

## 1. الأرقام

| البند | العدد |
|---|---|
| صفحات `page.tsx` | 118 |
| منها تحويل فقط | 10 |
| منها قابلة للقفل | 92 |
| مسارات `tenant.auth` | 330 |
| مسارات `platform.auth` | 61 |
| مسارات مؤسسة بصلاحية معلنة على المسار | 193 |
| مسارات مؤسسة تقرأ صلاحية داخل المتحكم فقط | 89 |
| مسارات مؤسسة بطريقة أخرى (`other`) | 48 |
| مسارات معفاة | 12 |
| مسارات لا تستدعيها أي صفحة ويب | 81 |
| صفحات غير مؤكدة | 10 |
| مسارات غير مؤكدة | 94 |

مسارات المنصة أصبحت 61 بدلا من 60، لأن `GET /platform/modules` أُضيف أثناء DAC-1. بعد هذه اللقطة (2026-12-24، OD-68) حُذف هذا المسار ومعه `PUT /tenants/{id}/modules`، ولا يزالان في `access-map.json`. المرجع الحالي هو `config/access_registry.php`.

## 2. معنى الحقول

| الحقل | المعنى |
|---|---|
| `requires` | الصفحة لا تؤدي وظيفتها بدونها، لأن السجل الذي تعمل عليه لا يُنشأ إلا هناك |
| `requires_any` | تكفي صفحة واحدة مفتوحة من كل مجموعة |
| `parent` | الصفحة الأم، وتُعد اعتمادية أساسية أيضا |
| `enhances` | صفحات تعتمد عليها هذه الصفحة جزئيا: تعمل وينقص منها جزء |
| `other_modules` | موديولات أخرى تقرأ منها الصفحة. `hard` يعني أن الجزء الرئيسي يفشل، و`partial` يعني أن قسما يختفي |
| `links_to` | روابط الصفحة إلى صفحات أخرى |
| `view_permissions` | تكفي واحدة منها |
| `actions` | عمليات الكتابة التي تستدعيها الصفحة، وصلاحية كل عملية |
| `owner_page` | الصفحة المالكة لمسار الكتابة |
| `consumers` | الصفحات التي تستدعي المسار |
| `exempt` | سبب إعفاء المسار من الربط بصفحة |

قيم `permission.source`:

- `route`: معلنة على المسار بـ `tenant.can`.
- `controller`: يقرؤها المتحكم. الأسماء مسجلة، أما طريقة جمعها (واحدة منها أو كلها) فتُراجع في الكود عند بناء السجل.
- `other`: لا صلاحية معلنة على المسار، والوصول محكوم بطريقة أخرى مثل الجلسة أو سجل المستخدم نفسه أو عضوية المقرر أو تصفية النتيجة. إن وُجدت أسماء فهي للتصفية.
- `platform.auth`: مسارات المنصة. لا يوجد لها كتالوج صلاحيات بعد (P13).

## 3. الصفحات

### إدارة وكادر (51)

| المفتاح | المسار | البوابة | الموديول | الأم أو التحويل | تُقفل؟ | صلاحية العرض | تعتمد أساسا على | جزئيا على |
|---|---|---|---|---|---|---|---|---|
| `admin.dashboard` | `/admin` | إدارة | core | — | لا | — | — | `admin.audit`، `admin.branches`، `admin.integrations`، `admin.roles`، `admin.settings`، `admin.users`، `admin.users.new`، `staff.packages`، `staff.payments` |
| `staff.dashboard` | `/teacher/dashboard` | إدارة، كادر | core | — | لا | — | — | `staff.attendance`، `staff.attendance.scan.session`، `staff.courses`، `staff.grading`، `staff.meetings`، `staff.payments`، `staff.students` |
| `staff.assistant` | `/teacher/assistant` | إدارة، كادر | core | `staff.dashboard` | نعم | `grades.view` | — | `staff.attendance`، `staff.payments` |
| `staff.root` | `/staff` | إدارة، كادر | core | تحويل إلى `staff.dashboard` | لا | — | — | — |
| `staff.courses` | `/teacher/courses` | إدارة، كادر | online | — | نعم | `courses.view`، `courses.create` | — | — |
| `staff.courses.detail` | `/teacher/courses/[id]` | إدارة، كادر | online | `staff.courses` | نعم | `courses.view` | — | `staff.media` |
| `staff.exams` | `/teacher/exams` | إدارة، كادر | assessment | — | نعم | `exams.view`، `exams.create` | `staff.courses` | `staff.assignments`، `staff.grading` |
| `staff.exams.builder` | `/teacher/courses/[id]/exams/[examId]/builder` | إدارة، كادر | assessment | `staff.exams` | نعم | `exams.create`، `exams.grade` | — | `staff.courses`، `staff.courses.detail`، موديول `offline`، موديول `online` |
| `staff.assignments` | `/teacher/assignments` | إدارة، كادر | assessment | — | نعم | `assignments.view`، `assignments.create` | `staff.courses` | `staff.exams`، `staff.grading` |
| `staff.assignments.detail` | `/teacher/courses/[id]/assignments/[assignmentId]` | إدارة، كادر | assessment | `staff.assignments` | نعم | `assignments.create`، `assignments.grade` | — | موديول `offline` |
| `staff.assessments` | `/teacher/assessments` | إدارة، كادر | assessment | تحويل إلى `staff.exams` | لا | — | — | — |
| `staff.grading` | `/teacher/grading` | إدارة، كادر | assessment | — | نعم | `assignments.grade`، `exams.grade` | `staff.exams` أو `staff.assignments` | موديول `online` |
| `staff.media` | `/teacher/media` | إدارة، كادر | online | — | نعم | `media.view`، `media.upload` | — | `admin.integrations`، `staff.courses` |
| `staff.meetings` | `/teacher/meetings` | إدارة، كادر | online | — | نعم | `meetings.view`، `meetings.create` | `staff.courses` أو `staff.classes` | `admin.integrations` |
| `staff.classes` | `/teacher/classes` | إدارة، كادر | offline | — | نعم | `classes.view` | — | `admin.branches` |
| `staff.classes.detail` | `/teacher/classes/[id]` | إدارة، كادر | offline | `staff.classes` | نعم | `classes.view` | — | `staff.sessions.detail` |
| `staff.sessions` | `/teacher/sessions` | إدارة، كادر | offline | — | نعم | `sessions.view` | `staff.classes` | — |
| `staff.sessions.legacy` | `/teacher/sessions/[id]` | إدارة، كادر | offline | تحويل إلى `staff.sessions.detail` | لا | — | — | — |
| `staff.sessions.detail` | `/staff/sessions/[id]` | إدارة، كادر | offline | `staff.sessions` | نعم | `sessions.view` | — | `staff.attendance.scan`، `staff.attendance.scan.session` |
| `staff.schedule` | `/staff/schedule` | إدارة، كادر | offline | — | نعم | `sessions.view` | `staff.classes` | `admin.branches` |
| `staff.attendance` | `/teacher/attendance` | إدارة، كادر | offline | — | نعم | `attendance.view`، `attendance.scan` | `staff.classes` | — |
| `staff.attendance.scan` | `/staff/attendance/scan` | إدارة، كادر | offline | `staff.attendance` | نعم | `classes.view` | — | — |
| `staff.attendance.scan.session` | `/staff/attendance/scan/[sessionId]` | إدارة، كادر | offline | `staff.attendance.scan` | نعم | `sessions.view` | — | `staff.attendance` |
| `staff.attendance.scan.legacy` | `/teacher/attendance/scan/[sessionId]` | إدارة، كادر | offline | تحويل إلى `staff.attendance.scan.session` | لا | — | — | — |
| `staff.students` | `/teacher/students` | إدارة، كادر | core | — | نعم | `students.view` | — | `staff.credentials` |
| `staff.students.detail` | `/teacher/students/[id]` | إدارة، كادر | core | `staff.students` | نعم | `students.view` | — | `staff.analytics`، `staff.courses.detail`، `staff.credentials`، موديول `analytics`، موديول `billing`، موديول `credentials` |
| `staff.registrations` | `/teacher/registrations` | إدارة، كادر | core | — | نعم | `students.create` | — | — |
| `staff.announcements` | `/teacher/announcements` | إدارة، كادر | core | — | نعم | `notifications.send` | — | `staff.students` |
| `staff.packages` | `/teacher/packages` | إدارة، كادر | billing | — | نعم | `packages.view`، `packages.create`، `packages.manage` | — | `staff.courses` |
| `admin.packages` | `/admin/packages` | إدارة | billing | تحويل إلى `staff.packages` | لا | — | — | — |
| `staff.payments` | `/teacher/payments` | إدارة، كادر | billing | — | نعم | `payments.view`، `payments.approve`، `payments.reject` | `staff.packages` | — |
| `staff.credentials` | `/teacher/credentials` | إدارة، كادر | credentials | — | نعم | `credentials.view` | — | `staff.students` |
| `staff.analytics` | `/teacher/analytics` | إدارة، كادر | analytics | — | نعم | `analytics.view` | — | `staff.students` |
| `staff.reports` | `/teacher/reports` | إدارة، كادر | analytics | — | نعم | `reports.generate`، `reports.view` | — | موديول `offline` (أساسي)، موديول `online` (أساسي) |
| `staff.profile` | `/teacher/profile` | إدارة، كادر | core | — | لا | — | — | — |
| `admin.academic_settings` | `/admin/academic-settings` | إدارة | core | — | نعم | `tenant.settings` | — | — |
| `admin.audit` | `/admin/audit` | إدارة | core | — | نعم | `audit.view` | — | — |
| `admin.branches` | `/admin/branches` | إدارة | offline | — | نعم | `branches.manage` | — | — |
| `admin.capacity` | `/admin/capacity` | إدارة | core | — | نعم | `tenant.settings`، `students.view` | — | — |
| `admin.integrations` | `/admin/integrations` | إدارة | core | — | نعم | `tenant.settings`، `roles.view` | — | `admin.waapi` |
| `admin.landing` | `/admin/landing` | إدارة | core | — | نعم | `tenant.branding` | — | — |
| `admin.payment_settings` | `/admin/payment-settings` | إدارة | billing | — | نعم | `tenant.settings` | — | — |
| `admin.plan` ⚠ | `/admin/plan` | إدارة | core | — | نعم | `tenant.settings` | — | — |
| `admin.reports` | `/admin/reports` | إدارة | analytics | — | نعم | `reports.generate`، `reports.view` | — | موديول `offline` (أساسي)، موديول `online` (أساسي) |
| `admin.roles` | `/admin/roles` | إدارة | core | — | لا | `roles.view`، `roles.manage` | — | — |
| `admin.settings` | `/admin/settings` | إدارة | core | — | نعم | `tenant.settings`، `tenant.branding`، `roles.view` | — | — |
| `admin.users` | `/admin/users` | إدارة | core | — | نعم | `users.view`، `students.view`، `staff.manage` | — | — |
| `admin.users.new` | `/admin/users/new` | إدارة | core | `admin.users` | نعم | `students.create`، `staff.manage`، `parents.manage` | — | `admin.branches`، `admin.roles`، موديول `offline` |
| `admin.users.detail` | `/admin/users/[id]` | إدارة | core | `admin.users` | نعم | `users.view` | — | موديول `billing` |
| `admin.users.import` | `/admin/students/import` | إدارة | core | `admin.users` | نعم | `students.create` | — | — |
| `admin.waapi` | `/admin/waapi` | إدارة | core | — | نعم | `tenant.settings`، `roles.view` | — | `admin.integrations` |

### طالب (23)

| المفتاح | المسار | البوابة | الموديول | الأم أو التحويل | تُقفل؟ | صلاحية العرض | تعتمد أساسا على | جزئيا على |
|---|---|---|---|---|---|---|---|---|
| `student.root` | `/student` | طالب | core | تحويل إلى `student.dashboard` | لا | — | — | — |
| `student.dashboard` | `/student/dashboard` | طالب | core | — | لا | — | — | `student.assignments`، `student.attendance`، `student.courses`، `student.courses.detail`، `student.courses.lesson`، `student.meetings`، موديول `analytics`، موديول `assessment`، موديول `online` |
| `student.courses` | `/student/courses` | طالب | online | — | نعم | `courses.view` | `staff.courses` | — |
| `student.courses.detail` | `/student/courses/[id]` | طالب | online | `student.courses` | نعم | `courses.view` | — | `student.plans` |
| `student.courses.lesson` | `/student/courses/[id]/lessons/[lessonId]` | طالب | online | `student.courses.detail` | نعم | `courses.view` | — | `student.plans` |
| `student.assignments` | `/student/assignments` | طالب | assessment | — | نعم | `assignments.view` | `staff.assignments` | `student.model_answers` |
| `student.assignments.detail` | `/student/courses/[id]/assignments/[assignmentId]` | طالب | assessment | `student.assignments` | نعم | `assignments.view` | — | `student.courses.detail` |
| `student.exams` | `/student/exams` | طالب | assessment | — | نعم | `exams.view` | `staff.exams` | `student.model_answers` |
| `student.assessments` | `/student/assessments` | طالب | assessment | تحويل إلى `student.exams` | لا | — | — | — |
| `student.exams.session` | `/exam/[courseId]/[examId]` | طالب | assessment | `student.exams` | نعم | `exams.view` | — | `student.courses.detail`، `student.exams.results` |
| `student.exams.take` | `/student/courses/[id]/exams/[examId]/take` | طالب | assessment | تحويل إلى `student.exams.session` | لا | — | — | — |
| `student.exams.results` | `/student/courses/[id]/exams/[examId]/results` | طالب | assessment | `student.exams` | نعم | `exams.view` | — | `student.courses.detail` |
| `student.model_answers` ⚠ | `/student/model-answers/[kind]/[courseId]/[id]` | طالب | assessment | — | نعم | — | `student.exams` أو `student.assignments` | — |
| `student.meetings` | `/student/meetings` | طالب | online | — | نعم | `meetings.view` | `staff.meetings` | — |
| `student.attendance` | `/student/attendance` | طالب | offline | — | نعم | — | `staff.attendance` أو `staff.sessions` | `student.card` |
| `student.card` | `/student/card` | طالب | offline | — | نعم | — | `staff.attendance` | `student.attendance` |
| `student.grades` ⚠ | `/student/grades` | طالب | core | — | نعم | `grades.view` | — | `student.assignments`، `student.exams`، موديول `analytics` |
| `student.plans` | `/student/plans` | طالب | billing | — | نعم | — | `staff.packages` | `student.payments`، `student.subscriptions` |
| `student.plans.pay` | `/student/plans/[id]/pay` | طالب | billing | `student.plans` | نعم | — | `admin.payment_settings` | `student.courses`، `student.payments` |
| `student.payments` | `/student/payments` | طالب | billing | — | نعم | — | `student.plans` أو `student.instalments` | `student.courses` |
| `student.subscriptions` | `/student/subscriptions` | طالب | billing | — | نعم | — | `staff.payments` | `student.courses`، `student.plans` |
| `student.instalments` | `/student/instalments` | طالب | billing | — | نعم | — | `student.plans` | — |
| `student.profile` | `/student/profile` | طالب | core | — | لا | — | — | موديول `credentials` |

### ولي أمر (5)

| المفتاح | المسار | البوابة | الموديول | الأم أو التحويل | تُقفل؟ | صلاحية العرض | تعتمد أساسا على | جزئيا على |
|---|---|---|---|---|---|---|---|---|
| `parent.root` | `/parent` | ولي أمر | parents | تحويل إلى `parent.dashboard` | لا | — | — | — |
| `parent.dashboard` | `/parent/dashboard` | ولي أمر | parents | — | لا | — | — | `parent.children.detail`، `staff.grading`، موديول `analytics`، موديول `billing` |
| `parent.children` | `/parent/children` | ولي أمر | parents | — | نعم | — | — | موديول `analytics` |
| `parent.children.detail` | `/parent/children/[id]` | ولي أمر | parents | `parent.children` | نعم | `students.view` | — | موديول `analytics`، موديول `online` |
| `parent.reports` ⚠ | `/parent/reports` | ولي أمر | analytics | — | نعم | — | — | — |

### مشتركة (2)

| المفتاح | المسار | البوابة | الموديول | الأم أو التحويل | تُقفل؟ | صلاحية العرض | تعتمد أساسا على | جزئيا على |
|---|---|---|---|---|---|---|---|---|
| `shared.notifications` ⚠ | `/notifications` | إدارة، كادر، طالب، ولي أمر | core | — | نعم | — | — | — |
| `shared.notifications.preferences` | `/notifications/preferences` | إدارة، كادر، طالب، ولي أمر | core | `shared.notifications` | نعم | — | — | — |

### منصة (13)

| المفتاح | المسار | البوابة | الموديول | الأم أو التحويل | تُقفل؟ | صلاحية العرض | تعتمد أساسا على | جزئيا على |
|---|---|---|---|---|---|---|---|---|
| `platform.root` | `/platform` | منصة | — | تحويل إلى `platform.dashboard` | لا | — | — | — |
| `platform.login` | `/platform/login` | منصة | — | — | لا | — | — | — |
| `platform.dashboard` | `/platform/dashboard` | منصة | — | — | لا | — | — | `platform.tenants` |
| `platform.tenants` ⚠ | `/platform/tenants` | منصة | — | — | نعم | — | — | — |
| `platform.applications` | `/platform/applications` | منصة | — | — | نعم | — | — | — |
| `platform.payments` | `/platform/payments` | منصة | — | — | نعم | — | — | — |
| `platform.capacity` | `/platform/capacity` | منصة | — | — | نعم | — | — | — |
| `platform.plans` | `/platform/plans` | منصة | — | — | نعم | — | — | — |
| `platform.support_sessions` | `/platform/support-sessions` | منصة | — | — | نعم | — | — | `platform.tenants` |
| `platform.storage` | `/platform/storage` | منصة | — | — | نعم | — | — | — |
| `platform.waapi` | `/platform/waapi` | منصة | — | — | نعم | — | — | — |
| `platform.audit` | `/platform/audit` | منصة | — | — | نعم | — | — | — |
| `platform.settings` | `/platform/settings` | منصة | — | — | نعم | — | — | — |

### عامة (24)

| المفتاح | المسار | البوابة | الموديول | الأم أو التحويل | تُقفل؟ | صلاحية العرض | تعتمد أساسا على | جزئيا على |
|---|---|---|---|---|---|---|---|---|
| `public.home` | `/` | عامة | — | — | لا | — | — | — |
| `public.about` | `/about` | عامة | — | — | نعم | — | — | — |
| `public.academies` | `/academies` | عامة | — | — | نعم | — | — | — |
| `public.contact` | `/contact` | عامة | — | — | نعم | — | `platform.settings` | — |
| `public.pricing` | `/pricing` | عامة | — | — | نعم | — | — | — |
| `public.teachers` | `/teachers` | عامة | — | — | نعم | — | — | — |
| `public.privacy` | `/privacy` | عامة | — | — | لا | — | — | — |
| `public.terms` | `/terms` | عامة | — | — | لا | — | — | — |
| `public.login` | `/login` | عامة | — | — | لا | — | — | — |
| `public.parent_login` | `/parent-login` | عامة | — | — | لا | — | — | — |
| `public.forgot_password` | `/forgot-password` | عامة | — | — | لا | — | — | — |
| `public.login_demo` | `/login/demo` | عامة | — | — | نعم | — | — | — |
| `public.workspaces` ⚠ | `/workspaces` | عامة | — | — | نعم | — | — | — |
| `public.register` | `/register` | عامة | — | — | نعم | — | `staff.registrations` | — |
| `public.register.status` | `/register/status` | عامة | — | `public.register` | نعم | — | — | — |
| `public.register_school` | `/register-school` | عامة | — | — | نعم | — | `platform.applications` | — |
| `public.register_school.status` | `/register-school/status` | عامة | — | `public.register_school` | نعم | — | — | — |
| `public.components` | `/components` | عامة | — | — | لا | — | — | — |
| `public.academy` ⚠ | `/a/[slug]` | عامة | core | — | نعم | — | — | `admin.landing` |
| `public.academy.courses` ⚠ | `/a/[slug]/courses` | عامة | online | `public.academy` | نعم | — | — | — |
| `public.academy.courses.detail` ⚠ | `/a/[slug]/courses/[id]` | عامة | online | `public.academy.courses` | نعم | — | — | — |
| `public.academy.teachers` | `/a/[slug]/teachers` | عامة | core | `public.academy` | نعم | — | — | — |
| `public.academy.teachers.detail` | `/a/[slug]/teachers/[id]` | عامة | core | `public.academy.teachers` | نعم | — | — | — |
| `public.academy.signup` | `/a/[slug]/signup` | عامة | core | `public.academy` | نعم | — | — | — |

ملاحظات على صفحات بعينها:

- `staff.assistant`: نفس مكون لوحة المساعد في staff.dashboard. لا يظهر في القائمة ولا يشير له أي رابط.
- `staff.grading`: القائمة تقبل assignments.grade أو exams.grade، لكن مسارات صندوق التصحيح تطلب exams.grade فقط.
- `staff.meetings`: الحصة المباشرة تُربط بمقرر أو بحصة أوفلاين (course_id أو session_id). الشاشة الحالية تختار مقررا فقط.
- `staff.classes.detail`: إنشاء الحصة المفردة يتم من هنا، وليس من صفحة الحصص.
- `staff.attendance`: attendance.scan وحدها تظهر الصفحة، لكن مسار المسح يطلب attendance.record.
- `staff.attendance.scan`: القراءة من me/sessions بصلاحية classes.view، والمسح نفسه بصلاحية attendance.record.
- `staff.profile`: ملف المعلم العام. القائمة لا تطلب صلاحية، والمسارات تسمح لصاحب الملف أو staff.manage.
- `admin.branches`: classrooms.manage وحدها لا تظهر الصفحة في القائمة مع أن المسارات تقبلها.
- `admin.integrations`: roles.view تظهر الصفحة في القائمة، لكن كل مساراتها تطلب tenant.settings.
- `admin.settings`: tenant.branding أو roles.view تظهر الصفحة، لكن مساراتها تطلب tenant.settings.
- `admin.waapi`: roles.view تظهر الصفحة في القائمة، لكن كل مساراتها تطلب tenant.settings.
- `student.grades`: الموديول core في القائمة، لكن المحتوى كله من assessment.
- `platform.payments`: عرض فقط: الصفحة لا تستدعي مسارات الاعتماد والرفض.
- `public.login_demo`: لها مفتاح خاص بها في إعدادات المنصة (demo_login_enabled).
- `public.workspaces`: لها مفتاح خاص بها في الخادم (identity.enabled).
- `public.register_school`: المدرس المستقل يتفعل فورا؛ الاعتماد على الطلبات يخص المؤسسات فقط.
- `public.components`: معرض التصميم. يرجع 404 في نسخة الإنتاج.
- `public.academy.signup`: لصانع المحتوى فقط، والحساب يفتح فورا بدون مراجعة.

## 4. تصحيحات على جدول 6.3 في الخطة

| الصفحة | المكتوب في الخطة | الموجود في الكود |
|---|---|---|
| الوسائط | تعتمد أساسا على المقررات | جزئي: المقرر والدرس اختياريان عند الرفع |
| الحصص المباشرة | تعتمد أساسا على المقررات | مقرر أو حصة أوفلاين، والشاشة الحالية تختار مقررا فقط |
| التصحيح | الاختبارات أو الواجبات | صحيح، لكنه يحتاج حقل `requires_any`، والمخطط في 3.2 فيه `requires` فقط |
| الحضور والمسح | تعتمد على الحصص | تعتمد على الشعب: الحصة تُنشأ من صفحة الشعبة أو من الجدول، وصفحة الحصص للعرض فقط |
| أكواد الدخول، طلبات التسجيل | تعتمد أساسا على الطلاب | لا اعتماد أساسي: صفحة الطلاب للعرض، والطالب يُنشأ من المستخدمين أو الاستيراد أو قبول الطلب |
| التحليلات، التقارير | أقسامها تتبع الموديولز | التقارير التفصيلية تفشل كلها إذا أُقفل `online` أو `offline`، لأن الصفحة تحمل الطلاب والمقررات والشعب معا |
| اختباراتي | تعتمد على موادي | تعتمد على صفحة الاختبارات عند الكادر. لا تمر من موادي |
| درجاتي | — | `core` في القائمة، ومحتواها من `assessment`، والمعدل من `analytics` |
| اشتراكاتي | سلسلة الباقات والدفع | تعتمد على مراجعة المدفوعات: الاشتراك ينشأ عند اعتماد الدفعة |
| سجل الحضور | تعتمد على الحضور | صفحة الحضور أو تفاصيل الحصة، فكلتاهما ترصد |
| الملخص والأبناء لولي الأمر | لا اعتماد | جزئي على `analytics`، والملخص على `billing` أيضا، وتفاصيل الابن على `online` |
| غير مذكورة | — | الإعلانات، السعة، خطة المنصة، الإعدادات الأكاديمية، إعدادات المؤسسة، سجل التدقيق، مركز الإشعارات، الملفات الشخصية، `/workspaces`، وصفحات المنصة |

صلاحيات في الكتالوج لا يستخدمها الكود: **13** وليست 9 (P8): `assignments.publish`، `assignments.update`، `credentials.issue`، `devices.replace`، `exams.publish`، `exams.update`، `lessons.view`، `media.delete`، `metrics.manage`، `progress.view`، `students.delete`، `subscriptions.manage`، `users.create`.

## 5. غير مؤكد

### صفحات

- `admin.plan` (`/admin/plan`): هل يسمح للسوبر أدمن بقفل صفحة فواتير المنصة؟ لم يذكرها القسم 3.4.
- `student.model_answers` (`/student/model-answers/[kind]/[courseId]/[id]`): صفحة داخلية لها صفحتان أم (الاختبارات والواجبات)، والسجل يسمح بأم واحدة. سجلت بلا أم وبشرط requires_any.
- `student.grades` (`/student/grades`): هل ينتقل الموديول إلى assessment؟ القائمة تطبق ذلك على صانع المحتوى فقط.
- `parent.reports` (`/parent/reports`): هل يتبع القفل موديول parents أيضا؟ القائمة تفحص analytics فقط.
- `shared.notifications` (`/notifications`): القسم 3.4 لا يذكر مركز الإشعارات. سجل قابلا للقفل.
- `platform.tenants` (`/platform/tenants`): حُسم (OD-68): الموديولات تُفتح وتُقفل من `platform.access` وحدها، وهي صفحة لا تُقفل.
- `public.workspaces` (`/workspaces`): بوابة دخول بديلة: هل تعد من صفحات الدخول التي لا تقفل؟
- `public.academy` (`/a/[slug]`): هل هي «الصفحة الرئيسية» لبوابة الأكاديمية فلا تقفل؟ سجلت قابلة للقفل.
- `public.academy.courses` (`/a/[slug]/courses`): الموديول online مستنتج من المحتوى؛ لم يُفحص هل المسار العام يتبع الموديول.
- `public.academy.courses.detail` (`/a/[slug]/courses/[id]`): الموديول online مستنتج من المحتوى؛ لم يُفحص هل المسار العام يتبع الموديول.

### مسارات تستدعيها صفحات، ومالكها يحتاج قرارا

| المسار | المالك المقترح | الصفحات المستخدمة | السبب |
|---|---|---|---|
| `POST courses/{courseId}/{kind}/{id}/model-answers/auto-release` | — | `staff.assignments.detail`، `staff.exams.builder` | المسار مشترك بين الاختبارات والواجبات ({kind})، فمالكه يتحدد من قيمة kind. |
| `POST courses/{courseId}/{kind}/{id}/model-answers/release` | — | `staff.assignments.detail`، `staff.exams.builder` | المسار مشترك بين الاختبارات والواجبات ({kind})، فمالكه يتحدد من قيمة kind. |
| `POST courses/{courseId}/{kind}/{id}/model-answers/revoke` | — | `staff.assignments.detail`، `staff.exams.builder` | المسار مشترك بين الاختبارات والواجبات ({kind})، فمالكه يتحدد من قيمة kind. |
| `POST courses/{courseId}/{kind}/{id}/questions/{questionId}/image` | — | `staff.assignments.detail`، `staff.exams.builder` | المسار مشترك بين الاختبارات والواجبات ({kind})، فمالكه يتحدد من قيمة kind. |
| `DELETE courses/{courseId}/{kind}/{id}/questions/{questionId}/image` | — | `staff.assignments.detail`، `staff.exams.builder` | المسار مشترك بين الاختبارات والواجبات ({kind})، فمالكه يتحدد من قيمة kind. |
| `POST entitlements/{id}/revoke` | `admin.users.detail` | `admin.users.detail`، `staff.students.detail` | كتابة تستخدمها أكثر من صفحة. المالك المسجل مقترح، ويحتاج قرارا قبل أن يتبع القفل صفحة واحدة. |
| `POST parents` | `admin.users` | `admin.users`، `admin.users.new` | كتابة تستخدمها أكثر من صفحة. المالك المسجل مقترح، ويحتاج قرارا قبل أن يتبع القفل صفحة واحدة. |
| `POST payment-requests` | `student.plans.pay` | `student.instalments`، `student.plans.pay` | كتابة تستخدمها أكثر من صفحة. المالك المسجل مقترح، ويحتاج قرارا قبل أن يتبع القفل صفحة واحدة. |
| `POST reports` | `staff.reports` | `admin.reports`، `parent.reports`، `staff.reports` | كتابة تستخدمها أكثر من صفحة. المالك المسجل مقترح، ويحتاج قرارا قبل أن يتبع القفل صفحة واحدة. |
| `POST sessions/{sessionId}/attendance` | `staff.attendance` | `staff.attendance`، `staff.attendance.scan.session`، `staff.sessions.detail` | كتابة تستخدمها أكثر من صفحة. المالك المسجل مقترح، ويحتاج قرارا قبل أن يتبع القفل صفحة واحدة. |
| `POST students/{studentId}/entitlements` | `admin.users.detail` | `admin.users.detail`، `staff.students.detail` | كتابة تستخدمها أكثر من صفحة. المالك المسجل مقترح، ويحتاج قرارا قبل أن يتبع القفل صفحة واحدة. |
| `POST tenants/{id}/support-access` | `platform.support_sessions` | `platform.support_sessions`، `platform.tenants` | كتابة تستخدمها أكثر من صفحة. المالك المسجل مقترح، ويحتاج قرارا قبل أن يتبع القفل صفحة واحدة. |
| `POST users/{id}/reset-password` | `admin.users` | `admin.users`، `admin.users.detail` | كتابة تستخدمها أكثر من صفحة. المالك المسجل مقترح، ويحتاج قرارا قبل أن يتبع القفل صفحة واحدة. |

### مسارات لا تستدعيها أي صفحة ويب

الصفحة المالكة هنا مقترحة من اسم المورد فقط، لذلك كلها `confirmed: false`. قد يستخدمها عميل آخر غير الويب.

| المسار | الموديول | الصفحة المقترحة |
|---|---|---|
| `GET analytics/classes/{id}` | analytics | `staff.analytics` |
| `GET analytics/courses/{id}` | analytics | `staff.analytics` |
| `PUT attendance-records/{id}` | offline | `staff.attendance` |
| `GET billing/pricing` | billing | `student.plans.pay` |
| `GET branches/{id}/classrooms` | offline | `admin.branches` |
| `GET classes/{classId}/schedules` | offline | `staff.schedule` |
| `GET classes/{classId}/sessions/{id}` | offline | `staff.sessions` |
| `PUT classes/{id}` | offline | `staff.classes` |
| `DELETE classes/{id}` | offline | `staff.classes` |
| `GET classrooms` | offline | `admin.branches` |
| `GET classrooms/{id}` | offline | `admin.branches` |
| `GET courses/{courseId}/assignments` | assessment | `staff.assignments` |
| `PUT courses/{courseId}/assignments/{id}` | assessment | `staff.assignments` |
| `DELETE courses/{courseId}/assignments/{id}` | assessment | `staff.assignments` |
| `POST courses/{courseId}/assignments/{id}/publish-grades` | assessment | `staff.grading` |
| `POST courses/{courseId}/assignments/{id}/submissions/{submissionId}/answers/{answerId}/grade` | assessment | `staff.grading` |
| `POST courses/{courseId}/enroll` | online | `staff.courses` |
| `GET courses/{courseId}/enrollments` | online | `staff.courses` |
| `GET courses/{courseId}/exams` | assessment | `staff.exams` |
| `DELETE courses/{courseId}/exams/{id}` | assessment | `staff.exams` |
| `POST courses/{courseId}/exams/{id}/archive` | assessment | `staff.exams` |
| `POST courses/{courseId}/exams/{id}/publish-grades` | assessment | `staff.grading` |
| `GET courses/{courseId}/lessons` | online | `staff.courses.detail` |
| `POST courses/{courseId}/question-banks` | assessment | `staff.exams` |
| `PUT courses/{courseId}/question-banks/{bankId}` | assessment | `staff.exams` |
| `DELETE courses/{courseId}/question-banks/{bankId}` | assessment | `staff.exams` |
| `POST courses/{courseId}/question-banks/{bankId}/questions` | assessment | `staff.exams` |
| `PUT courses/{courseId}/question-banks/{bankId}/questions/{questionId}` | assessment | `staff.exams` |
| `DELETE courses/{courseId}/question-banks/{bankId}/questions/{questionId}` | assessment | `staff.exams` |
| `GET courses/{id}/modules` | online | `staff.courses.detail` |
| `POST courses/{id}/modules/reorder` | online | `staff.courses.detail` |
| `POST credentials/verify` | credentials | `staff.credentials` |
| `POST credentials/{id}/activate` | credentials | `staff.credentials` |
| `GET integrations/waapi/apps` | — | `admin.waapi` |
| `POST integrations/waapi/apps` | — | `admin.waapi` |
| `DELETE integrations/waapi/apps/{uuid}` | — | `admin.waapi` |
| `GET integrations/waapi/contact-presence` | — | `admin.waapi` |
| `GET integrations/waapi/groups` | — | `admin.waapi` |
| `POST integrations/waapi/messages/status` | — | `admin.waapi` |
| `GET integrations/waapi/webhook-settings` | — | `admin.waapi` |
| `POST integrations/waapi/webhook-settings` | — | `admin.waapi` |
| `PUT lessons/{id}` | online | `staff.courses.detail` |
| `GET me/classes` | — | `staff.classes` |
| `GET me/courses` | — | `staff.courses` |
| `GET me/students` | — | `staff.students` |
| `GET media/{id}` | online | `staff.media` |
| `GET meetings/{id}` | online | `staff.meetings` |
| `GET metrics` | analytics | `staff.analytics` |
| `POST metrics` | analytics | `staff.analytics` |
| `GET metrics/{id}` | analytics | `staff.analytics` |
| `POST metrics/{id}/versions` | analytics | `staff.analytics` |
| `PUT modules/{id}` | online | `staff.courses.detail` |
| `POST modules/{id}/lessons/reorder` | online | `staff.courses.detail` |
| `GET parents/{id}` | — | `admin.users` |
| `GET payment-requests/{id}` | billing | `staff.payments` |
| `GET platform/directory/academies` | — | `platform.tenants` |
| `POST platform/directory/academies/{id}/toggle` | — | `platform.tenants` |
| `GET platform/directory/teachers` | — | `platform.tenants` |
| `POST platform/directory/teachers/{id}/toggle-featured` | — | `platform.tenants` |
| `GET platform/payments/reports` | — | `platform.payments` |
| `GET platform/payments/{tenantId}/{paymentId}` | — | `platform.payments` |
| `POST platform/payments/{tenantId}/{paymentId}/approve` | — | `platform.payments` |
| `GET platform/payments/{tenantId}/{paymentId}/proof` | — | `platform.payments` |
| `POST platform/payments/{tenantId}/{paymentId}/reject` | — | `platform.payments` |
| `GET platform/pricing` | — | `platform.settings` |
| `PUT platform/pricing` | — | `platform.settings` |
| `POST platform/support-sessions` | — | `platform.support_sessions` |
| `GET registration-requests/pending-count` | — | `staff.registrations` |
| `GET reports/{id}/download` | analytics | `staff.reports` |
| `GET roles/{id}` | — | `admin.roles` |
| `POST sessions/{id}/cancel` | offline | `staff.sessions` |
| `POST sessions/{id}/start` | offline | `staff.sessions` |
| `POST sessions/{sessionId}/homework-checks` | offline | `staff.sessions.detail` |
| `GET staff/{id}` | — | `admin.users` |
| `POST staff/{id}/assignments` | — | `admin.users` |
| `POST students/whatsapp/bulk` | — | `staff.students` |
| `PUT students/{id}` | — | `staff.students` |
| `GET students/{studentId}/enrollments` | online | `staff.students` |
| `GET students/{studentId}/instalments` | billing | `admin.users.detail` |
| `GET tenants/{id}` | — | `platform.tenants` |
| `PUT tenants/{id}` | — | `platform.tenants` |

### حدود الطريقة

- الربط بين الصفحة والمسار ثابت (تحليل الكود)، ولم يُجرَّب في المتصفح. الاستدعاء المشروط بصلاحية يُحسب كأنه يحدث دائما.
- الروابط التي يرسلها الخادم داخل الإشعارات غير محسوبة في `links_to`.
- `requires` و`enhances` و`lockable` و`module` للصفحات تصنيف يدوي مبني على الكود. لم يراجعه المالك بعد.

## 6. المسارات المعفاة

| المسار | السبب |
|---|---|
| `POST auth/logout` | الدخول والخروج وجلسة المستخدم |
| `GET auth/me` | الدخول والخروج وجلسة المستخدم |
| `GET me/announcements` | نافذة الإعلان في كل البوابات |
| `POST me/announcements/{id}/dismiss` | نافذة الإعلان في كل البوابات |
| `POST me/announcements/{id}/seen` | نافذة الإعلان في كل البوابات |
| `POST notifications/read-all` | جرس الإشعارات في كل البوابات |
| `GET notifications/sign-ups` | جرس الإشعارات في كل البوابات |
| `GET notifications/unread-count` | جرس الإشعارات في كل البوابات |
| `POST notifications/{id}/read` | جرس الإشعارات في كل البوابات |
| `POST platform/auth/logout` | جلسة موظف المنصة |
| `GET platform/auth/me` | جلسة موظف المنصة |
| `POST platform/support-sessions/{id}/end` | شريط جلسة الدعم في كل البوابات؛ لا بد أن تعمل الخروج دائما |

## 7. صفحات تحتاج فصل صلاحيات

| الصفحة | الوضع الحالي |
|---|---|
| `staff.exams`، `staff.exams.builder` | `exams.create` تغطي الإضافة والتعديل والحذف والنشر والإغلاق والأرشفة وبنك الأسئلة |
| `staff.assignments`، `staff.assignments.detail` | `assignments.create` تغطي الإضافة والتعديل والحذف وأسئلة الواجب |
| `staff.grading` | قراءة الصندوق والنشر الجماعي يطلبان `exams.grade` حتى للواجبات، فمن يملك `assignments.grade` فقط يرى الصفحة ولا تعمل |
| `staff.courses.detail` | `courses.update` تغطي الوحدات والغلاف وتعيين المساعدين، و`courses.delete` تغطي حذف الوحدة |
| `staff.classes`، `staff.classes.detail` | `classes.update` تغطي التعديل والحذف وتعيين المساعدين |
| `staff.schedule` | `sessions.create` تغطي الإضافة والحذف والتوليد |
| `staff.attendance` | `attendance.record` تغطي الرصد والمسح والحذف، و`attendance.scan` وحدها لا تكفي للمسح |
| `staff.students`، `staff.credentials` | إرسال واتساب للطالب يطلب `students.view` فقط |
| `staff.registrations`، `admin.users.import` | `students.create` تغطي قبول الطلبات ورفضها والاستيراد |
| `staff.announcements` | `notifications.send` تغطي العرض والإرسال والسحب |
| `staff.packages` | `packages.manage` تغطي التعديل والأرشفة وخطة الأقساط |
| `admin.users`، `admin.users.detail` | `users.update` تغطي إعادة كلمة المرور وربط الهوية، و`parents.manage` و`staff.manage` لكل العمليات |
| `admin.branches` | `branches.manage` و`classrooms.manage` لكل العمليات |
| `admin.roles` | `roles.manage` لكل العمليات |
| صفحات الإعدادات | `tenant.settings` تتحكم في 35 مسارا: الدفع، واتساب، Google، السعة، الخطة، الشعار، الإشعارات، الإعدادات الأكاديمية |
| كل صفحات المنصة | لا توجد صلاحيات أصلا (P13) |

## 8. نتيجة التحقق

```text
page.tsx files: 118 | pages in map: 118 | missing or extra: 0
protected routes: 391 | routes in map: 391 | missing: 0
duplicate page keys: 0 | duplicate route ids: 0
navigation items checked: 62 | differences in module or permission: 0
unresolved references, unknown modules or permissions, unclassified routes, dependency cycles: 0
```
