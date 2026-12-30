<?php

namespace App\Domain\Communication;

use App\Support\AcademyTime;
use Illuminate\Support\Carbon;

/**
 * R8-1: every notification event with its Arabic template, target recipients, and default channels.
 * OD-33: Routing to student and/or parent, plus WhatsApp template mapping.
 * Templates must never contain secrets (credential secrets, tokens, codes).
 */
final class NotificationCatalog
{
    public const PAYMENT_SUBMITTED = 'payment_submitted';

    public const PAYMENT_APPROVED = 'payment_approved';

    public const PAYMENT_REJECTED = 'payment_rejected';

    public const SUBSCRIPTION_EXPIRING = 'subscription_expiring';

    /** Somebody signed up with the academy; the web app shows it as a wide pop-up. Mail goes to the main email. */
    public const STUDENT_SIGNED_UP = 'student_signed_up';

    /** The learner's own receipt for a payment request (PAYMENT_SUBMITTED is the reviewers' side). */
    public const PAYMENT_RECEIVED = 'payment_received';

    public const INSTALMENT_DUE_SOON = 'instalment_due_soon';

    public const EXAM_REMINDER = 'exam_reminder';

    /** ADR-012 §7: an instalment is past its grace period and access to the package is suspended. */
    public const INSTALMENT_OVERDUE = 'instalment_overdue';

    /** ADR-012 §7: staff side of the same event. */
    public const INSTALMENT_OVERDUE_STAFF = 'instalment_overdue_staff';

    public const GRADE_PUBLISHED = 'grade_published';

    public const ASSIGNMENT_DUE = 'assignment_due';

    public const EXAM_OPENED = 'exam_opened';

    public const SESSION_SCHEDULED = 'session_scheduled';

    public const SESSION_CANCELLED = 'session_cancelled';

    public const ATTENDANCE_ABSENT = 'attendance_absent';

    public const ATTENDANCE_LATE = 'attendance_late';

    public const HOMEWORK_MISSING = 'homework_missing';

    public const SESSION_REMINDER = 'session_reminder';

    public const WEEKLY_REPORT = 'weekly_report';

    /** Events that only make sense for a school: hidden from a content creator's preferences (ADR-012). */
    public const SCHOOL_ONLY = [
        self::ATTENDANCE_ABSENT, self::ATTENDANCE_LATE, self::HOMEWORK_MISSING, self::SESSION_REMINDER, self::WEEKLY_REPORT,
    ];

    public const CREDENTIAL_ISSUED = 'credential_issued';

    public const DEVICE_UNBOUND = 'device_unbound';

    public const SUPPORT_SESSION_STARTED = 'support_session_started';

    /** ADR-006: the platform changed the academy's seats, or refused its request. */
    public const CAPACITY_UPDATED = 'capacity_updated';

    /** OD-37: an academy announcement sent as a normal (bell) notification. */
    public const ANNOUNCEMENT = 'announcement';

    public const SESSION_RESCHEDULED = 'session_rescheduled';

    public const SCHEDULE_CHANGED = 'schedule_changed';

    /** A grade the student already saw was corrected. */
    public const GRADE_UPDATED = 'grade_updated';

    /**
     * @return array<string, array{label: string, title: string, message: string, mail: bool, recipients: string, whatsapp_template?: string|null}>
     */
    public static function all(): array
    {
        return [
            self::ANNOUNCEMENT => [
                'label' => 'تعميمات الأكاديمية',
                'title' => ':title',
                'message' => ':body',
                'mail' => false,
                'recipients' => 'both',
            ],
            self::STUDENT_SIGNED_UP => [
                'label' => 'تسجيل طالب جديد',
                'title' => 'تسجيل جديد',
                'message' => ':student :text',
                'mail' => false,
                'recipients' => 'staff',
            ],
            self::PAYMENT_SUBMITTED => [
                'label' => 'طلبات دفع جديدة',
                'title' => 'طلب دفع جديد',
                'message' => 'أرسل :student طلب دفع لباقة «:package» بانتظار المراجعة.',
                'mail' => false,
                'recipients' => 'staff',
            ],
            self::PAYMENT_RECEIVED => [
                'label' => 'استلام طلب الدفع',
                'title' => 'استلمنا طلب الدفع',
                'message' => 'استلمنا طلب الدفع لـ«:package» وهو قيد المراجعة. بنبلغك أول ما ينقبل أو ينرفض.',
                'mail' => true,
                'recipients' => 'student',
            ],
            self::INSTALMENT_DUE_SOON => [
                'label' => 'تذكير بموعد القسط',
                'title' => 'قسط قرب ميعاده',
                'message' => 'القسط رقم :sequence من باقة «:package» مستحق بتاريخ :date.',
                'mail' => true,
                'recipients' => 'both',
            ],
            self::EXAM_REMINDER => [
                'label' => 'تذكير بالاختبارات',
                'title' => 'تذكير باختبار',
                'message' => 'اختبار «:title» :when.',
                'mail' => true,
                'recipients' => 'student',
            ],
            self::PAYMENT_APPROVED => [
                'label' => 'قبول المدفوعات',
                'title' => 'تم قبول الدفع',
                'message' => 'تم قبول طلب الدفع لباقة «:package» وتفعيل الاشتراك.',
                'mail' => true,
                'recipients' => 'both',
                'whatsapp_template' => 'sahaba_payment_approved',
            ],
            self::PAYMENT_REJECTED => [
                'label' => 'رفض المدفوعات',
                'title' => 'تم رفض طلب الدفع',
                'message' => 'تم رفض طلب الدفع لباقة «:package». السبب: :reason',
                'mail' => true,
                'recipients' => 'both',
                'whatsapp_template' => 'sahaba_payment_rejected',
            ],
            self::INSTALMENT_OVERDUE => [
                'label' => 'تأخر الأقساط',
                'title' => 'تم إيقاف الوصول لتأخر القسط',
                'message' => 'القسط رقم :sequence من باقة «:package» متأخر منذ :date. ادفع القسط ليعود الوصول.',
                'mail' => true,
                'recipients' => 'both',
            ],
            self::INSTALMENT_OVERDUE_STAFF => [
                'label' => 'أقساط متأخرة',
                'title' => 'قسط متأخر',
                'message' => 'تم إيقاف وصول :student لباقة «:package» لتأخر القسط رقم :sequence.',
                'mail' => false,
                'recipients' => 'staff',
            ],
            self::SUBSCRIPTION_EXPIRING => [
                'label' => 'قرب انتهاء الاشتراك',
                'title' => 'اشتراكك يقترب من الانتهاء',
                'message' => 'ينتهي اشتراك باقة «:package» بتاريخ :date.',
                'mail' => true,
                'recipients' => 'both',
                'whatsapp_template' => 'sahaba_subscription_expiring',
            ],
            self::GRADE_PUBLISHED => [
                'label' => 'نشر الدرجات',
                'title' => 'درجة جديدة',
                'message' => 'تم نشر نتيجة :title.',
                'mail' => false,
                'recipients' => 'both',
                'whatsapp_template' => 'sahaba_grade_published',
            ],
            self::ASSIGNMENT_DUE => [
                'label' => 'قرب موعد الواجبات',
                'title' => 'موعد تسليم قريب',
                'message' => 'موعد تسليم «:title» بتاريخ :date.',
                'mail' => false,
                'recipients' => 'student',
            ],
            self::EXAM_OPENED => [
                'label' => 'فتح الاختبارات',
                'title' => 'اختبار جديد متاح',
                'message' => 'أصبح اختبار «:title» متاحاً الآن.',
                'mail' => false,
                'recipients' => 'student',
            ],
            self::SESSION_SCHEDULED => [
                'label' => 'جدولة الحصص',
                'title' => 'حصة جديدة',
                'message' => 'تمت جدولة حصة «:title» بتاريخ :date.',
                'mail' => false,
                'recipients' => 'student',
            ],
            self::SESSION_CANCELLED => [
                'label' => 'إلغاء الحصص',
                'title' => 'تم إلغاء حصة',
                'message' => 'تم إلغاء حصة «:title».',
                'mail' => false,
                'recipients' => 'both',
            ],
            self::SESSION_RESCHEDULED => [
                'label' => 'تغيير موعد حصة',
                'title' => 'تغيّر موعد الحصة',
                'message' => 'حصة «:title» صارت يوم :date.',
                'mail' => true,
                'recipients' => 'both',
            ],
            self::SCHEDULE_CHANGED => [
                'label' => 'تغيير الموعد الأسبوعي',
                'title' => 'تغيّر الموعد الأسبوعي',
                'message' => 'موعد شعبة «:title» الأسبوعي صار :slot.',
                'mail' => true,
                'recipients' => 'both',
            ],
            self::GRADE_UPDATED => [
                'label' => 'تعديل الدرجات',
                'title' => 'تم تعديل درجة',
                'message' => 'تم تعديل نتيجة :title.',
                'mail' => false,
                'recipients' => 'both',
            ],
            self::ATTENDANCE_ABSENT => [
                'label' => 'غياب الأبناء',
                'title' => 'تسجيل غياب',
                'message' => 'تم تسجيل غياب :student عن حصة «:title».',
                'mail' => true,
                'recipients' => 'both',
                'whatsapp_template' => 'sahaba_attendance_absent',
            ],
            self::ATTENDANCE_LATE => [
                'label' => 'تأخير الأبناء',
                'title' => 'تسجيل تأخير',
                'message' => 'تم تسجيل تأخير :student عن حصة «:title».',
                'mail' => true,
                'recipients' => 'both',
                'whatsapp_template' => 'sahaba_attendance_late',
            ],
            self::HOMEWORK_MISSING => [
                'label' => 'متابعة الواجبات غير المنجزة',
                'title' => 'عدم تسليم الواجب',
                'message' => 'لم يقم :student بأداء واجب الحصة «:title».',
                'mail' => true,
                'recipients' => 'both',
                'whatsapp_template' => 'sahaba_homework_missing',
            ],
            self::SESSION_REMINDER => [
                'label' => 'تذكير بموعد الحصة',
                'title' => 'تذكير بالحصة القادمة',
                'message' => 'تذكير: حصة «:title» يوم :date.',
                'mail' => true,
                'recipients' => 'student',
            ],
            self::WEEKLY_REPORT => [
                'label' => 'التقرير الأسبوعي لولي الأمر',
                'title' => 'التقرير الأسبوعي للطالب',
                'message' => 'إليك التقرير الأسبوعي لأداء :student في الحضور والواجبات والدرجات.',
                'mail' => true,
                'recipients' => 'parent',
                'whatsapp_template' => 'sahaba_weekly_report',
            ],
            self::CREDENTIAL_ISSUED => [
                'label' => 'إصدار أكواد الدخول',
                'title' => 'تم إصدار كود دخول',
                'message' => 'تم إصدار كود دخول لحسابك. استلمه من إدارة الأكاديمية.',
                'mail' => true,
                'recipients' => 'student',
            ],
            self::DEVICE_UNBOUND => [
                'label' => 'فك ربط الأجهزة',
                'title' => 'تم فك ربط جهازك',
                'message' => 'تم فك ربط جهازك بكود الدخول. سيرتبط الكود بالجهاز التالي الذي تسجّل الدخول منه.',
                'mail' => true,
                'recipients' => 'student',
            ],
            self::CAPACITY_UPDATED => [
                'label' => 'السعة والمقاعد',
                'title' => 'تحديث على السعة',
                'message' => ':text',
                'mail' => true,
                'recipients' => 'staff',
            ],
            self::SUPPORT_SESSION_STARTED => [
                'label' => 'جلسات الدعم الفني',
                'title' => 'بدأت جلسة دعم فني',
                'message' => 'بدأ فريق دعم المنصة جلسة دعم مؤقتة داخل مؤسستك.',
                'mail' => true,
                'recipients' => 'staff',
            ],
        ];
    }

    /**
     * Get target recipient scope ('both' | 'student' | 'parent' | 'staff') for an event.
     */
    public static function recipients(string $event): string
    {
        return self::all()[$event]['recipients'] ?? 'both';
    }

    /**
     * Get approved WhatsApp template name if configured for the event.
     */
    public static function whatsappTemplate(string $event): ?string
    {
        return self::all()[$event]['whatsapp_template'] ?? null;
    }

    /**
     * «١٢ نوفمبر ٢٠٢٦» (Gregorian, Arabic-Indic digits, OD-17/OD-18).
     */
    public static function date(mixed $value): string
    {
        if (! $value) {
            return '—';
        }

        $text = Carbon::parse($value)->locale('ar')->translatedFormat('j F Y');

        return strtr($text, array_combine(range(0, 9), ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩']));
    }

    public static function has(string $event): bool
    {
        return array_key_exists($event, self::all());
    }

    /** Date and time as the app shows them (Saudi time). */
    public static function dateTime(mixed $value): string
    {
        $local = Carbon::parse($value)->setTimezone(AcademyTime::timezone());
        $time = strtr($local->format('g:i'), array_combine(range(0, 9), ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩']));

        return self::date($local).' الساعة '.$time.($local->hour < 12 ? ' صباحاً' : ' مساءً');
    }

    /**
     * @param  array<string, scalar|null>  $params
     */
    public static function render(string $template, array $params): string
    {
        foreach ($params as $key => $value) {
            $template = str_replace(':'.$key, (string) $value, $template);
        }

        return $template;
    }
}
