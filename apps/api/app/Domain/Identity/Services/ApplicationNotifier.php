<?php

namespace App\Domain\Identity\Services;

use App\Jobs\SendNotificationEmail;
use App\Models\OrganizationApplication;

/**
 * Emails the person who applied for an organization account (no tenant exists yet, so no tenant mail
 * settings): receipt, approval, rejection. The rejection reason is the platform team's own text.
 */
class ApplicationNotifier
{
    public function submitted(OrganizationApplication $application, string $trackingCode): void
    {
        $url = config('platform.web_url').'/register-school/status?slug='.urlencode($application->slug).'&code='.urlencode($trackingCode);
        $this->send($application, 'وصلنا طلب تسجيل مؤسستك', "طلب «{$application->name}» قيد المراجعة من فريق المنصة. أول ما يتخذ قرار بنرسل لك إيميل، وتقدر تتابع الحالة في أي وقت برمز المتابعة: {$trackingCode}", 'تابع حالة طلبك', $url);
    }

    public function approved(OrganizationApplication $application, string $tenantSlug): void
    {
        $url = config('platform.web_url').'/login?tenant='.urlencode($tenantSlug);
        $this->send($application, 'تمت الموافقة على مؤسستك', "تم إنشاء مؤسسة «{$application->name}». ادخل بالإيميل وكلمة المرور اللي اخترتها وقت التسجيل.", 'ادخل حسابك', $url);
    }

    public function rejected(OrganizationApplication $application, string $reason): void
    {
        $this->send($application, 'ما قدرنا نوافق على طلبك', "طلب «{$application->name}» انرفض. السبب: {$reason}");
    }

    private function send(OrganizationApplication $application, string $title, string $body, ?string $actionLabel = null, ?string $actionUrl = null): void
    {
        rescue(function () use ($application, $title, $body, $actionLabel, $actionUrl) {
            SendNotificationEmail::dispatch($application->admin_email, $application->admin_name, AccountMailer::PLATFORM, $title, $body, actionLabel: $actionLabel, actionUrl: $actionUrl);
        });
    }
}
