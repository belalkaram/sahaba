<?php

namespace App\Domain\Platform\Capacity;

use App\Domain\Communication\NotificationCatalog;
use App\Domain\Communication\NotificationService;
use App\Domain\Identity\Services\AccountMailer;
use App\Jobs\SendNotificationEmail;
use App\Models\CapacityRequest;
use App\Models\PlatformSetting;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;

/**
 * Tells the other side about seats: the platform when an academy asks, the academy when the platform answers or changes
 * its limit. A failure here never fails the request or the decision.
 */
class CapacityNotices
{
    public function __construct(private readonly NotificationService $notifications, private readonly TenantRunner $runner) {}

    /** Mail to the platform's main address, when one is set. The console shows the request either way. */
    public function requested(Tenant $tenant, CapacityRequest $request): void
    {
        rescue(function () use ($tenant, $request) {
            if (! $email = PlatformSetting::getValue(PlatformSetting::NOTIFICATION_EMAIL)) {
                return;
            }
            SendNotificationEmail::dispatch($email, AccountMailer::PLATFORM, AccountMailer::PLATFORM, 'طلب زيادة سعة جديد', '«'.$tenant->name.'» أرسلت طلب زيادة سعة ينتظر قرارك.',
                actionLabel: 'راجع الطلب', actionUrl: config('platform.web_url').'/platform/capacity', details: [
                    ['المقاعد المطلوبة', (string) $request->seats_requested],
                    ['المبلغ', $request->amount.' '.$request->currency],
                ]);
        });
    }

    public function quotaChanged(Tenant $tenant, int $quota): void
    {
        $this->tellAcademy($tenant, 'عدد المقاعد المسموح لحسابك الآن: '.$quota.'.');
    }

    public function rejected(Tenant $tenant, string $reason): void
    {
        $this->tellAcademy($tenant, 'لم تتم الموافقة على طلب زيادة السعة. السبب: '.$reason);
    }

    private function tellAcademy(Tenant $tenant, string $text): void
    {
        rescue(fn () => $this->runner->run($tenant, fn () => $this->notifications->send(
            NotificationCatalog::CAPACITY_UPDATED, $this->notifications->usersWithPermission('capacity.request'), ['text' => $text], '/admin/capacity')));
    }
}
