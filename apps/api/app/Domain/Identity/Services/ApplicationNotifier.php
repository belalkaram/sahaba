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
    private const PLATFORM = 'منصة سحابة';

    public function submitted(OrganizationApplication $application, string $trackingCode): void
    {
        $url = config('platform.web_url').'/register-school/status?slug='.urlencode($application->slug).'&code='.urlencode($trackingCode);
        $this->send($application, 'وصلنا طلب تسجيل مؤسستك', "فريق المنصة بيراجع طلب «{$application->name}». تقدر تتابع حالته من الرابط: {$url}");
    }

    public function approved(OrganizationApplication $application, string $tenantSlug): void
    {
        $url = config('platform.web_url').'/login?tenant='.urlencode($tenantSlug);
        $this->send($application, 'تمت الموافقة على مؤسستك', "اتعملت مؤسسة «{$application->name}». ادخل بالإيميل والباسورد اللي اخترتهم من: {$url}");
    }

    public function rejected(OrganizationApplication $application, string $reason): void
    {
        $this->send($application, 'ما قدرنا نوافق على طلبك', "طلب «{$application->name}» اترفض. السبب: {$reason}");
    }

    private function send(OrganizationApplication $application, string $title, string $body): void
    {
        SendNotificationEmail::dispatch($application->admin_email, $application->admin_name, self::PLATFORM, $title, $body);
    }
}
