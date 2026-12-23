<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Integrations\Exceptions\ProviderException;
use App\Domain\Integrations\Waapi\PlatformWaapiSettingsService;
use App\Domain\Integrations\Waapi\WaapiClient;
use App\Http\Controllers\Controller;
use App\Models\Staff;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantRunner;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Super Admin WAAPI management: shared platform credentials and direct/bulk messaging
 * to registered organizations and teachers without webhooks.
 */
class PlatformWaapiController extends Controller
{
    public function __construct(
        private readonly PlatformWaapiSettingsService $platformWaapi,
    ) {}

    public function settings(): JsonResponse
    {
        return ApiResponse::success([
            'waapi' => $this->platformWaapi->status(),
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'enabled' => 'sometimes|boolean',
            'base_url' => 'sometimes|nullable|url|max:255',
            'auth_key' => 'sometimes|nullable|string|min:4|max:255',
            'app_key' => 'sometimes|nullable|string|max:255',
        ]);

        $actorId = $request->attributes->get('platform_actor_id');

        return ApiResponse::success([
            'waapi' => $this->platformWaapi->update($validated, is_string($actorId) ? $actorId : null),
        ]);
    }

    public function destroySettings(Request $request): JsonResponse
    {
        $actorId = $request->attributes->get('platform_actor_id');

        return ApiResponse::success([
            'waapi' => $this->platformWaapi->disconnect(is_string($actorId) ? $actorId : null),
        ]);
    }

    public function devices(): JsonResponse
    {
        try {
            return ApiResponse::success([
                'result' => $this->platformWaapi->client()->listDevices(),
            ]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function recipients(TenantRunner $runner): JsonResponse
    {
        $organizations = [];
        $teachers = [];

        $tenants = Tenant::query()
            ->where('status', 'active')
            ->orderBy('name')
            ->get();

        foreach ($tenants as $tenant) {
            try {
                $runner->run($tenant, function () use ($tenant, &$organizations, &$teachers): void {
                    $ownerUser = TenantUser::query()
                        ->where('status', 'active')
                        ->whereHas('roles', fn ($q) => $q->where('name', 'owner'))
                        ->first()
                        ?? TenantUser::query()
                            ->where('status', 'active')
                            ->where('type', 'staff')
                            ->first();

                    $organizations[] = [
                        'id' => $tenant->id,
                        'name' => $tenant->name,
                        'slug' => $tenant->slug,
                        'type' => $tenant->type,
                        'organization_kind' => $tenant->organization_kind,
                        'owner_name' => $ownerUser?->name,
                        'owner_phone' => $ownerUser?->phone,
                    ];

                    $teacherRows = Staff::query()
                        ->with('user')
                        ->where('staff_type', 'teacher')
                        ->get();

                    $seenUserIds = [];
                    foreach ($teacherRows as $staff) {
                        $u = $staff->user;
                        if (! $u || $u->status !== 'active') {
                            continue;
                        }
                        $seenUserIds[] = $u->id;
                        $teachers[] = [
                            'tenant_id' => $tenant->id,
                            'tenant_name' => $tenant->name,
                            'tenant_slug' => $tenant->slug,
                            'user_id' => $u->id,
                            'name' => $u->name,
                            'phone' => $u->phone,
                        ];
                    }

                    if (
                        in_array($tenant->type, ['individual_teacher', 'content_creator'], true)
                        && $ownerUser
                        && ! in_array($ownerUser->id, $seenUserIds, true)
                    ) {
                        $teachers[] = [
                            'tenant_id' => $tenant->id,
                            'tenant_name' => $tenant->name,
                            'tenant_slug' => $tenant->slug,
                            'user_id' => $ownerUser->id,
                            'name' => $ownerUser->name,
                            'phone' => $ownerUser->phone,
                        ];
                    }
                });
            } catch (Throwable) {
                $organizations[] = [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'slug' => $tenant->slug,
                    'type' => $tenant->type,
                    'organization_kind' => $tenant->organization_kind,
                    'owner_name' => null,
                    'owner_phone' => null,
                ];
            }
        }

        return ApiResponse::success([
            'organizations' => $organizations,
            'teachers' => $teachers,
        ]);
    }

    public function sendMessage(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'to' => 'nullable|string|max:40',
            'recipients' => 'nullable|array|min:1|max:100',
            'recipients.*.phone' => 'required|string|max:40',
            'recipients.*.name' => 'nullable|string|max:120',
            'recipients.*.tenant_id' => 'nullable|uuid',
            'recipients.*.user_id' => 'nullable|uuid',
            'message' => 'required_without:file|nullable|string|max:4096',
            'file' => 'nullable|url|max:1024',
        ]);

        $targets = [];
        if (! empty($validated['recipients'])) {
            $targets = $validated['recipients'];
        } elseif (! empty($validated['to'])) {
            $targets = [['phone' => $validated['to'], 'name' => null]];
        }

        if (empty($targets)) {
            return ApiResponse::error(
                'VALIDATION_FAILED',
                'يرجى تحديد رقم هاتف أو مستلم واحد على الأقل.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        try {
            $client = $this->platformWaapi->client();
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }

        $useApp = $this->platformWaapi->hasAppKey();
        $file = isset($validated['file']) && trim((string) $validated['file']) !== '' ? trim((string) $validated['file']) : null;
        $message = (string) ($validated['message'] ?? '');
        $type = $file !== null ? 'media' : 'text';

        $sent = 0;
        $failed = 0;
        $results = [];

        foreach ($targets as $target) {
            $phone = WaapiClient::normalizePhone((string) $target['phone']);
            $label = (string) ($target['name'] ?? $phone);

            if ($phone === '') {
                $failed++;
                $results[] = ['phone' => '', 'name' => $label, 'status' => 'failed', 'error' => 'رقم هاتف غير صالح.'];

                continue;
            }

            $payload = array_filter([
                'to' => $phone,
                'type' => $type,
                'message' => $message !== '' ? $message : null,
                'file' => $file,
            ], static fn ($v) => $v !== null);

            try {
                $res = $useApp ? $client->createMessage($payload) : $client->sendMessage($payload);
                $providerId = (string) ($res['data']['id'] ?? $res['message_id'] ?? $res['id'] ?? '');
                $sent++;
                $results[] = [
                    'phone' => $phone,
                    'name' => $label,
                    'status' => 'sent',
                    'message_id' => $providerId !== '' ? $providerId : null,
                ];
            } catch (ProviderException $e) {
                $failed++;
                $results[] = [
                    'phone' => $phone,
                    'name' => $label,
                    'status' => 'failed',
                    'error' => $e->getMessage(),
                ];
            }
        }

        AuditLogger::log(
            action: 'platform.waapi.send',
            entityType: 'PlatformWaapi',
            entityId: 'broadcast',
            payload: [
                'sent' => $sent,
                'failed' => $failed,
                'total' => count($targets),
            ]
        );

        return ApiResponse::success([
            'sent' => $sent,
            'failed' => $failed,
            'results' => $results,
        ]);
    }

    private function providerError(ProviderException $e): JsonResponse
    {
        $status = $e->getCode() >= 400 && $e->getCode() < 600 ? $e->getCode() : Response::HTTP_BAD_GATEWAY;

        return ApiResponse::error('WAAPI_ERROR', $e->getMessage(), $status);
    }
}
