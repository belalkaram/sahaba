<?php

namespace App\Support\Audit;

/**
 * Plain Arabic for the audit log: what each recorded action means and the subject it belongs to.
 * AuditCatalogTest fails when code logs an action that is missing here.
 */
final class AuditCatalog
{
    /** Subject shown in the filter => Arabic label. */
    public const GROUPS = [
        'students' => 'الطلاب وأولياء الأمور',
        'staff' => 'الموظفين والصلاحيات',
        'learning' => 'المحتوى والمواد',
        'attendance' => 'الحصص والحضور',
        'grades' => 'الدرجات والواجبات',
        'money' => 'المدفوعات والباقات',
        'access' => 'الدخول والأجهزة',
        'places' => 'الفروع والقاعات',
        'messages' => 'الإعلانات والرسائل',
        'settings' => 'الإعدادات',
        'platform' => 'إدارة المنصة',
    ];

    /** action => [group, what happened (after the actor's name)] */
    public const ACTIONS = [
        'student.created' => ['students', 'أضاف طالب جديد'],
        'student.updated' => ['students', 'عدّل بيانات طالب'],
        'student.status_changed' => ['students', 'غيّر حالة حساب طالب'],
        'student.registration.approved' => ['students', 'قبل طلب تسجيل طالب'],
        'student.registration.rejected' => ['students', 'رفض طلب تسجيل طالب'],
        'parent.created' => ['students', 'أضاف ولي أمر'],
        'parent.portal_login' => ['students', 'دخل بوابة ولي الأمر'],
        'parent.child_linked' => ['students', 'ربط طالب بولي أمره'],
        'parent.child_unlinked' => ['students', 'فك ربط طالب من ولي أمره'],

        'staff.created' => ['staff', 'أضاف موظف جديد'],
        'staff.assignments_updated' => ['staff', 'عدّل مهام موظف'],
        'staff.photo.updated' => ['staff', 'غيّر صورة موظف'],
        'staff.photo.removed' => ['staff', 'حذف صورة موظف'],
        'staff.public_profile.updated' => ['staff', 'عدّل الملف العام لمعلم'],
        'role.created' => ['staff', 'أنشأ دور جديد'],
        'role.updated' => ['staff', 'عدّل صلاحيات دور'],
        'role.deleted' => ['staff', 'حذف دور'],
        'user_roles.updated' => ['staff', 'غيّر أدوار مستخدم'],
        'user_access.updated' => ['staff', 'غيّر صلاحيات خاصة لموظف'],
        'class.assistant_assigned' => ['staff', 'أسند مساعد لشعبة'],
        'class.assistant_unassigned' => ['staff', 'شال مساعد من شعبة'],
        'course.assistant_assigned' => ['staff', 'أسند مساعد لمادة'],
        'course.assistant_unassigned' => ['staff', 'شال مساعد من مادة'],

        'course.teacher_changed' => ['learning', 'نقل مادة لمدرس ثاني'],
        'lesson_question.created' => ['learning', 'أضاف سؤال داخل درس'],
        'lesson_question.updated' => ['learning', 'عدّل سؤال داخل درس'],
        'lesson_question.deleted' => ['learning', 'حذف سؤال من درس'],
        'course.cover.updated' => ['learning', 'غيّر صورة مادة'],
        'course.cover.removed' => ['learning', 'حذف صورة مادة'],
        'material.created' => ['learning', 'أضاف ملف لدرس'],
        'material.deleted' => ['learning', 'حذف ملف من درس'],
        'media.uploaded' => ['learning', 'رفع فيديو'],
        'media.upload_failed' => ['learning', 'فشل رفع فيديو'],
        'meeting.created' => ['learning', 'أنشأ حصة مباشرة'],
        'meeting.ended' => ['learning', 'أنهى حصة مباشرة'],
        'meeting.cancelled' => ['learning', 'ألغى حصة مباشرة'],

        'attendance.recorded' => ['attendance', 'سجّل حضور طالب'],
        'attendance.scanned' => ['attendance', 'سجّل حضور طالب بالكود'],
        'attendance.corrected' => ['attendance', 'عدّل حضور طالب'],
        'attendance.bulk_recorded' => ['attendance', 'سجّل حضور باقي الشعبة'],
        'attendance.deleted' => ['attendance', 'حذف سجل حضور'],
        'session.started' => ['attendance', 'بدأ حصة'],
        'session.ended' => ['attendance', 'أنهى حصة'],
        'session.auto_ended' => ['attendance', 'انتهت حصة تلقائياً'],
        'session.reopened' => ['attendance', 'أعاد فتح حصة'],
        'session.rescheduled' => ['attendance', 'نقل حصة لموعد ثاني'],
        'session.cancelled' => ['attendance', 'ألغى حصة'],
        'class.deleted' => ['attendance', 'حذف شعبة'],
        'class.archived' => ['attendance', 'أرشف شعبة'],
        'class.capacity_overridden' => ['attendance', 'أضاف طالب لشعبة مكتملة'],
        'enrollment.study_mode_changed' => ['learning', 'غيّر طريقة دراسة طالب'],
        'class.study_mode_changed' => ['attendance', 'غيّر طريقة دراسة طالب'],
        'class_schedule.updated' => ['attendance', 'عدّل موعد في الجدول'],
        'class_schedule.created' => ['attendance', 'أضاف موعد للجدول'],
        'class_schedule.deleted' => ['attendance', 'حذف موعد من الجدول'],
        'class_schedule.sessions_generated' => ['attendance', 'ولّد حصص من الجدول'],

        'offline_assessment.created' => ['grades', 'أضاف اختبار ورقي'],
        'offline_scores.recorded' => ['grades', 'رصد درجات اختبار ورقي'],
        'homework_check.recorded' => ['grades', 'سجّل متابعة واجب'],
        'homework_check.bulk_recorded' => ['grades', 'سجّل متابعة واجب لمجموعة طلاب'],

        'payment.approved' => ['money', 'قبل طلب دفع'],
        'payment.cash_recorded' => ['money', 'سجّل دفع نقدي'],
        'payment.rejected' => ['money', 'رفض طلب دفع'],
        'registrations.reviewer_allowed' => ['staff', 'سمح لمساعد يراجع طلبات التسجيل'],
        'registrations.reviewer_revoked' => ['staff', 'شال مراجعة طلبات التسجيل من مساعد'],
        'payments.payment_reviewer_allowed' => ['money', 'سمح لمساعد يراجع المدفوعات'],
        'payments.payment_reviewer_revoked' => ['money', 'منع مساعد من مراجعة المدفوعات'],
        'package.created' => ['money', 'أنشأ باقة'],
        'package.updated' => ['money', 'عدّل باقة'],
        'package.archived' => ['money', 'أرشف باقة'],
        'package.instalment_plan.updated' => ['money', 'عدّل خطة أقساط'],
        'package.instalment_plan.deleted' => ['money', 'حذف خطة أقساط'],
        'instalment.access_suspended' => ['money', 'أوقف وصول طالب لتأخر القسط'],
        'instalment.access_restored' => ['money', 'رجّع وصول طالب بعد دفع القسط'],
        'entitlement.granted' => ['money', 'أعطى طالب صلاحية وصول'],
        'entitlement.revoked' => ['money', 'سحب صلاحية وصول من طالب'],
        'tenant.platform_invoice.submitted' => ['money', 'أرسل إثبات دفع فاتورة المنصة'],

        'credential.issued' => ['access', 'أصدر كود دخول'],
        'credential.revoked' => ['access', 'ألغى كود دخول'],
        'credential.device_replaced' => ['access', 'بدّل جهاز طالب'],
        'credential.device_unbound' => ['access', 'فك ربط جهاز طالب'],
        'device_replacement.requested' => ['access', 'طلب تبديل جهاز'],
        'student.devices.reset' => ['access', 'صفّر أجهزة طالب'],
        'user.password_reset' => ['access', 'أصدر كلمة مرور جديدة لمستخدم'],
        'user.password_reset_by_email' => ['access', 'غيّر كلمة مروره بالإيميل'],
        'identity.signed_in' => ['access', 'دخل بالحساب الموحّد'],
        'identity.workspace.opened' => ['access', 'فتح مساحة عمل'],
        'identity.link.invited' => ['access', 'دعا مستخدم لربط حسابه'],
        'identity.link.accepted' => ['access', 'وافق على ربط الحساب'],
        'identity.link.declined' => ['access', 'رفض ربط الحساب'],
        'identity.link.revoked' => ['access', 'ألغى ربط حساب'],

        'branch.created' => ['places', 'أضاف فرع'],
        'branch.updated' => ['places', 'عدّل بيانات فرع'],
        'branch.deleted' => ['places', 'حذف فرع'],
        'classroom.created' => ['places', 'أضاف قاعة'],
        'classroom.updated' => ['places', 'عدّل بيانات قاعة'],
        'classroom.deleted' => ['places', 'حذف قاعة'],

        'announcement.published' => ['messages', 'نشر إعلان'],
        'announcement.withdrawn' => ['messages', 'سحب إعلان'],
        'contact_message.received' => ['messages', 'أرسل رسالة تواصل'],
        'contact_message.handled' => ['messages', 'عالج رسالة تواصل'],

        'tenant.settings.updated' => ['settings', 'عدّل إعدادات المؤسسة'],
        'tenant.academic_settings.updated' => ['settings', 'عدّل الإعدادات الأكاديمية'],
        'tenant.notification_settings.updated' => ['settings', 'غيّر الإيميل الأساسي للتنبيهات'],
        'tenant.payment_settings.updated' => ['settings', 'عدّل وسائل الدفع'],
        'tenant.learner_access.updated' => ['settings', 'عدّل حد الأجهزة'],
        'tenant.landing.published' => ['settings', 'نشر الصفحة العامة'],
        'tenant.landing.listed' => ['settings', 'أظهر الأكاديمية في صفحة سحابة'],
        'tenant.landing.unlisted' => ['settings', 'أخفى الأكاديمية من صفحة سحابة'],
        'tenant.logo.updated' => ['settings', 'غيّر الشعار'],
        'tenant.logo.removed' => ['settings', 'حذف الشعار'],
        'tenant.capacity.requested' => ['settings', 'طلب زيادة السعة'],
        'integrations.google.connected' => ['settings', 'ربط حساب Google'],
        'integrations.google.disconnected' => ['settings', 'فصل حساب Google'],
        'integrations.google.broken' => ['settings', 'انقطع ربط حساب Google'],

        'tenant.created' => ['platform', 'أنشأ مؤسسة'],
        'tenant.updated' => ['platform', 'عدّل بيانات مؤسسة'],
        'tenant.activated' => ['platform', 'فعّل مؤسسة'],
        'tenant.suspended' => ['platform', 'أوقف مؤسسة'],
        'tenant.owner_created' => ['platform', 'أضاف حساب مالك لمؤسسة'],
        'tenant.owner_updated' => ['platform', 'عدّل بيانات دخول مالك مؤسسة'],
        'tenant.data_wiped' => ['platform', 'مسح بيانات مؤسسة'],
        'tenant.deleted' => ['platform', 'حذف مؤسسة نهائياً'],
        'tenant.modules_updated' => ['platform', 'غيّر الخدمات المفعّلة لمؤسسة'],
        'tenant.converted_to_organization' => ['platform', 'حوّل حساب معلم إلى مؤسسة'],
        'tenant.seat_quota.initialised' => ['platform', 'حدد السعة الأولى لمؤسسة'],
        'support.access_code_issued' => ['platform', 'فتح جلسة دعم فني'],
        'support.token_issued' => ['platform', 'دخل بجلسة دعم فني'],
        'platform.support_session_ended' => ['platform', 'أنهى جلسة دعم فني'],
        'platform.waapi.send' => ['platform', 'أرسل رسالة واتساب من المنصة'],
        'platform.access.reset' => ['platform', 'مسح قيود الصفحات من الخادم'],
        'platform.access.applied' => ['platform', 'غيّر الصفحات والموديولز المفتوحة'],
        'platform.access.reverted' => ['platform', 'تراجع عن تغيير في الصفحات'],
        'platform.role_template.updated' => ['platform', 'عدّل قالب دور'],
        'platform.login' => ['platform', 'دخل إدارة المنصة'],
        'platform.settings.updated' => ['platform', 'عدّل إعدادات المنصة'],
        'platform.pricing.updated' => ['platform', 'عدّل أسعار المنصة'],
        'platform.plan.set' => ['platform', 'حدد خطة المنصة لمؤسسة'],
        'platform.plan.status' => ['platform', 'تغيّرت حالة خطة مؤسسة'],
        'platform.invoice.paid' => ['platform', 'اعتمد دفع فاتورة منصة'],
        'platform.invoice.returned' => ['platform', 'رجّع إثبات دفع فاتورة منصة'],
        'platform.payment.approved' => ['platform', 'قبل دفعة من إدارة المنصة'],
        'platform.payment.rejected' => ['platform', 'رفض دفعة من إدارة المنصة'],
        'platform.capacity.approved' => ['platform', 'وافق على زيادة السعة'],
        'platform.capacity.rejected' => ['platform', 'رفض زيادة السعة'],
        'platform.capacity.quota_set' => ['platform', 'حدد سعة مؤسسة'],
        'platform.capacity.default_set' => ['platform', 'غيّر السعة الافتراضية'],
        'platform.directory.academy_updated' => ['platform', 'عدّل ظهور مؤسسة في الدليل'],
        'platform.directory.featured_toggled' => ['platform', 'غيّر تمييز مؤسسة في الدليل'],
        'platform.organization_application.approved' => ['platform', 'قبل طلب تسجيل مؤسسة'],
        'platform.organization_application.rejected' => ['platform', 'رفض طلب تسجيل مؤسسة'],
        'organization_application.submitted' => ['platform', 'قدّم طلب تسجيل مؤسسة'],
        'creator_application.submitted' => ['platform', 'قدّم طلب تسجيل صانع محتوى'],
        'platform.tenant_domain.replace_dev_host' => ['platform', 'صحّح نطاق مؤسسة'],
        'platform.drive_account.connected' => ['platform', 'ربط حساب تخزين'],
        'platform.drive_account.disconnected' => ['platform', 'فصل حساب تخزين'],
        'platform.drive_account.updated' => ['platform', 'عدّل حساب تخزين'],
        'platform.drive_account.broken' => ['platform', 'انقطع حساب تخزين'],
        'platform.drive_pool.full' => ['platform', 'امتلأ تخزين الفيديوهات'],
    ];

    /** Payload keys worth showing; ids and technical keys are left out. */
    public const FIELDS = [
        'name' => 'الاسم', 'title' => 'العنوان', 'code' => 'الكود', 'status' => 'الحالة', 'reason' => 'السبب', 'note' => 'ملاحظة',
        'amount' => 'المبلغ', 'price' => 'السعر', 'currency' => 'العملة', 'period_month' => 'الشهر', 'sequence' => 'رقم القسط',
        'duration_months' => 'المدة (شهور)', 'duration_days' => 'المدة (أيام)', 'instalment_count' => 'عدد الأقساط', 'grace_days' => 'أيام السماح',
        'email' => 'الإيميل', 'phone' => 'الجوال', 'contact_phone' => 'الجوال', 'city' => 'المدينة', 'address' => 'العنوان بالتفصيل',
        'manager_name' => 'المسؤول', 'working_hours' => 'أوقات العمل', 'notes' => 'ملاحظات', 'capacity' => 'السعة', 'floor' => 'الدور',
        'relation_type' => 'صلة القرابة', 'count' => 'العدد', 'notification_email' => 'الإيميل الأساسي',
        'old_status' => 'الحالة قبل', 'new_status' => 'الحالة بعد', 'at_risk_attendance_below' => 'حد الحضور', 'at_risk_score_below' => 'حد الدرجات',
        'accepts_registrations' => 'استقبال طلبات التسجيل', 'brand_tagline' => 'الوصف القصير',
    ];

    private const VALUES = [
        'active' => 'نشط', 'inactive' => 'موقوف', 'suspended' => 'موقوف', 'pending' => 'بانتظار المراجعة', 'approved' => 'مقبول', 'rejected' => 'مرفوض',
        'archived' => 'مؤرشف', 'present' => 'حاضر', 'absent' => 'غايب', 'late' => 'متأخر', 'excused' => 'بعذر',
        'father' => 'أب', 'mother' => 'أم', 'guardian' => 'ولي أمر', 'enabled' => 'مفعّل', 'disabled' => 'معطّل',
    ];

    public static function label(string $action): string
    {
        return self::ACTIONS[$action][1] ?? 'نفّذ إجراء في النظام';
    }

    public static function group(string $action): ?string
    {
        return self::ACTIONS[$action][0] ?? null;
    }

    /** @return list<string> */
    public static function actionsIn(string $group): array
    {
        return array_keys(array_filter(self::ACTIONS, fn (array $entry) => $entry[0] === $group));
    }

    /**
     * @param  array<string, mixed>|null  $payload
     * @return list<array{label: string, value: string}>
     */
    public static function details(?array $payload): array
    {
        $details = [];
        foreach ($payload ?? [] as $key => $value) {
            if (! isset(self::FIELDS[$key]) || $value === null || $value === '' || is_array($value)) {
                continue;
            }
            $text = is_bool($value) ? ($value ? 'نعم' : 'لا') : (string) $value;
            $details[] = ['label' => self::FIELDS[$key], 'value' => self::VALUES[$text] ?? $text];
        }

        return $details;
    }
}
