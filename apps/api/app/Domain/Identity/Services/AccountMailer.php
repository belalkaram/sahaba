<?php

namespace App\Domain\Identity\Services;

use App\Jobs\SendNotificationEmail;
use App\Models\Tenant;

/**
 * Account emails: welcome on a new account, and the student registration request (received, approved, rejected).
 * Sent on sign-up only, never on sign-in. A mail problem never fails the sign-up itself.
 */
class AccountMailer
{
    public const PLATFORM = 'منصة سحابة';

    /** A new account: self sign-up, or one an administrator created. No password is ever mailed. */
    public function welcome(?string $email, string $name, Tenant $tenant, bool $selfSignup = true): void
    {
        $this->send(
            $email,
            $name,
            $tenant->name,
            'أهلاً بيك في '.$tenant->name,
            $selfSignup
                ? 'حسابك اتعمل بنجاح وتقدر تدخل بيه من دلوقتي.'
                : 'اتعمل لك حساب على المنصة. بيانات الدخول هتاخدها من إدارة '.$tenant->name.'.',
            'ادخل حسابك',
            $this->loginUrl($tenant->slug),
        );
    }

    /**
     * One email for all the academies the applicant picked.
     *
     * @param  list<array{slug: string, name: string|null, status: string, reference_code: string|null}>  $results
     */
    public function studentRequestReceived(?string $email, string $name, array $results): void
    {
        $submitted = array_values(array_filter($results, fn (array $r) => $r['status'] === 'submitted'));
        if ($submitted === []) {
            return;
        }

        $details = [];
        foreach ($submitted as $r) {
            $details[] = [(string) $r['name'], 'رقم الطلب '.$r['reference_code'].' — رمز الأكاديمية '.$r['slug']];
        }
        $query = count($submitted) === 1
            ? '?'.http_build_query(['tenant' => $submitted[0]['slug'], 'ref' => $submitted[0]['reference_code']])
            : '';

        $this->send(
            $email,
            $name,
            self::PLATFORM,
            'وصلنا طلب تسجيلك',
            'طلبك قيد المراجعة. كل جهة بتراجع الطلب لوحدها، وأول ما يتخذ قرار هنبعت لك إيميل. تقدر تتابع الحالة برقم الطلب ورقم جوال الطالب.',
            'تابع حالة طلبك',
            $this->webUrl('/register/status'.$query),
            $details,
        );
    }

    public function studentRequestApproved(?string $email, string $name, Tenant $tenant): void
    {
        $this->send(
            $email,
            $name,
            $tenant->name,
            'تمت الموافقة على طلبك',
            $tenant->name.' وافقت على طلبك وحسابك بقى جاهز. ادخل برقم جوال الطالب وكلمة المرور اللي اخترتها وقت التسجيل.',
            'ادخل حسابك',
            $this->loginUrl($tenant->slug),
        );
    }

    public function studentRequestRejected(?string $email, string $name, Tenant $tenant): void
    {
        // The reviewer's note is internal; it is not mailed.
        $this->send(
            $email,
            $name,
            $tenant->name,
            'بخصوص طلب التسجيل',
            'للأسف '.$tenant->name.' ما قدرتش تقبل الطلب. تقدر تتواصل معاهم مباشرة، أو تقدّم لجهة تانية.',
            'قدّم لجهة تانية',
            $this->webUrl('/register'),
        );
    }

    /** @param  list<array{0: string, 1: string}>  $details */
    private function send(?string $email, string $name, string $sender, string $title, string $body, ?string $actionLabel = null, ?string $actionUrl = null, array $details = []): void
    {
        if ($email === null || trim($email) === '') {
            return;
        }

        // rescue(): with a sync queue an SMTP error would otherwise surface as a failed sign-up.
        rescue(function () use ($email, $name, $sender, $title, $body, $actionLabel, $actionUrl, $details) {
            SendNotificationEmail::dispatch($email, $name, $sender, $title, $body, actionLabel: $actionLabel, actionUrl: $actionUrl, details: $details);
        });
    }

    private function loginUrl(string $slug): string
    {
        return $this->webUrl('/login?tenant='.urlencode($slug));
    }

    private function webUrl(string $path): string
    {
        return config('platform.web_url').$path;
    }
}
