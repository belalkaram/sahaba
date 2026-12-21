<?php

namespace App\Http\Controllers\Api;

use App\Domain\Identity\Services\SignUpAlert;
use App\Http\Controllers\Controller;
use App\Models\TenantSetting;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/** The academy's main email: where it hears about new sign-ups. Kept out of the public /tenant/current payload. */
class TenantNotificationSettingsController extends Controller
{
    public function __construct(private readonly SignUpAlert $alert) {}

    public function show(): JsonResponse
    {
        return ApiResponse::success($this->payload());
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate(['notification_email' => 'present|nullable|email:rfc|max:255']);
        TenantSetting::setValue(TenantSetting::NOTIFICATION_EMAIL, $validated['notification_email']);
        AuditLogger::log(action: 'tenant.notification_settings.updated', entityType: 'TenantSetting', payload: $validated);

        return ApiResponse::success($this->payload());
    }

    /** @return array{notification_email: string|null, recipients: list<string>} */
    private function payload(): array
    {
        return [
            'notification_email' => TenantSetting::getValue(TenantSetting::NOTIFICATION_EMAIL),
            'recipients' => $this->alert->recipients(),
        ];
    }
}
