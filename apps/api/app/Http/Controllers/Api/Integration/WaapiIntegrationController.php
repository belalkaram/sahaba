<?php

namespace App\Http\Controllers\Api\Integration;

use App\Domain\Integrations\Exceptions\ProviderException;
use App\Domain\Integrations\Waapi\WaapiClient;
use App\Domain\Integrations\Waapi\WaapiSettingsService;
use App\Http\Controllers\Controller;
use App\Models\WhatsAppMessageLog;
use App\Support\ApiResponse;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin module for integrating with WAAPI (https://waapi.octopusteam.net/docs).
 * Protected by tenant + tenant.auth + tenant.can:integrations.whatsapp.
 */
class WaapiIntegrationController extends Controller
{
    public function __construct(
        private readonly WaapiSettingsService $waapi,
    ) {}

    public function settings(): JsonResponse
    {
        return ApiResponse::success([
            'waapi' => $this->waapi->status(),
        ]);
    }

    public function updateSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'enabled' => 'sometimes|boolean',
            'base_url' => 'sometimes|nullable|url|max:255',
            'auth_key' => 'sometimes|nullable|string|min:4|max:255',
            'app_key' => 'sometimes|nullable|string|max:255',
            'default_device_id' => 'sometimes|nullable|string|max:120',
        ]);

        return ApiResponse::success([
            'waapi' => $this->waapi->update($validated),
        ]);
    }

    public function destroySettings(): JsonResponse
    {
        return ApiResponse::success([
            'waapi' => $this->waapi->disconnect(),
        ]);
    }

    public function devices(): JsonResponse
    {
        try {
            return ApiResponse::success(['result' => $this->waapi->client()->listDevices()]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function createDevice(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => 'required|string|min:2|max:100',
        ]);

        try {
            return ApiResponse::success(
                ['result' => $this->waapi->client()->createDevice($validated['name'])],
                Response::HTTP_CREATED
            );
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function deleteDevice(string $uuid): JsonResponse
    {
        try {
            return ApiResponse::success(['result' => $this->waapi->client()->deleteDevice($uuid)]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function deviceQr(string $uuid): JsonResponse
    {
        try {
            return ApiResponse::success(['result' => $this->waapi->client()->getQr($uuid)]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function deviceStatus(string $uuid): JsonResponse
    {
        try {
            return ApiResponse::success(['result' => $this->waapi->client()->getDeviceStatus($uuid)]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function apps(): JsonResponse
    {
        try {
            return ApiResponse::success(['result' => $this->waapi->client()->listApps()]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function createApp(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'device_id' => 'required|string|max:120',
            'name' => 'required|string|min:2|max:100',
        ]);

        try {
            return ApiResponse::success(
                ['result' => $this->waapi->client()->createApp($validated['device_id'], $validated['name'])],
                Response::HTTP_CREATED
            );
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function deleteApp(string $uuid): JsonResponse
    {
        try {
            return ApiResponse::success(['result' => $this->waapi->client()->deleteApp($uuid)]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function groups(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'device_id' => 'required|string|max:120',
        ]);

        try {
            return ApiResponse::success([
                'result' => $this->waapi->client()->listGroups($validated['device_id']),
            ]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function sendMessage(Request $request, TenantContext $context): JsonResponse
    {
        $validated = $request->validate([
            'mode' => 'sometimes|in:auto,app,conversation,group',
            'to' => 'required_unless:mode,group|nullable|string|max:40',
            'recipient_user_id' => 'nullable|uuid',
            'group_id' => 'required_if:mode,group|nullable|string|max:120',
            'device_id' => 'nullable|string|max:120',
            'type' => 'sometimes|in:text,media,template',
            'message' => 'required_if:type,text|nullable|string|max:4096',
            'file' => 'nullable|url|max:1024',
            'template_id' => 'nullable|string|max:120',
            'variables' => 'nullable|array',
            'custom_data' => 'nullable|array',
        ]);

        $mode = $validated['mode'] ?? ($this->waapi->hasAppKey() ? 'app' : 'auto');
        $type = $validated['type'] ?? 'text';
        $client = $this->waapi->client();
        $tenantId = $context->getTenantOrFail()->id;
        $recipient = $mode === 'group' ? (string) ($validated['group_id'] ?? '') : (string) ($validated['to'] ?? '');
        $sanitizedPhone = $mode === 'group' ? $recipient : WaapiClient::normalizePhone($recipient);

        try {
            $result = match ($mode) {
                'group' => $client->sendGroupMessage(
                    (string) ($validated['device_id'] ?? ''),
                    $recipient,
                    (string) ($validated['message'] ?? '')
                ),
                'app' => $client->createMessage(array_filter([
                    'to' => $sanitizedPhone,
                    'type' => $type,
                    'message' => $validated['message'] ?? null,
                    'file' => $validated['file'] ?? null,
                    'template_id' => $validated['template_id'] ?? null,
                    'variables' => $validated['variables'] ?? null,
                ], fn ($v) => $v !== null)),
                'conversation' => $client->sendConversationMessage(array_filter([
                    'device_id' => $validated['device_id'] ?? null,
                    'to' => $sanitizedPhone,
                    'type' => $type,
                    'message' => $validated['message'] ?? null,
                    'custom_data' => $validated['custom_data'] ?? null,
                ], fn ($v) => $v !== null)),
                default => $client->sendMessage(array_filter([
                    'to' => $sanitizedPhone,
                    'type' => $type,
                    'message' => $validated['message'] ?? null,
                    'file' => $validated['file'] ?? null,
                    'template_id' => $validated['template_id'] ?? null,
                    'variables' => $validated['variables'] ?? null,
                    'custom_data' => $validated['custom_data'] ?? null,
                ], fn ($v) => $v !== null)),
            };

            $providerId = (string) ($result['data']['id'] ?? $result['message_id'] ?? $result['id'] ?? '');
            WhatsAppMessageLog::create([
                'tenant_id' => $tenantId,
                'recipient_phone' => $sanitizedPhone,
                'recipient_user_id' => $validated['recipient_user_id'] ?? null,
                'event_key' => 'admin.waapi.'.$mode,
                'template_name' => $validated['template_id'] ?? $type,
                'parameters' => ['message' => $validated['message'] ?? null],
                'status' => 'sent',
                'provider_message_id' => $providerId ?: null,
            ]);

            return ApiResponse::success(['result' => $result]);
        } catch (ProviderException $e) {
            WhatsAppMessageLog::create([
                'tenant_id' => $tenantId,
                'recipient_phone' => $sanitizedPhone,
                'recipient_user_id' => $validated['recipient_user_id'] ?? null,
                'event_key' => 'admin.waapi.'.$mode,
                'template_name' => $validated['template_id'] ?? $type,
                'parameters' => ['message' => $validated['message'] ?? null],
                'status' => 'failed',
                'error' => $e->getMessage(),
            ]);

            return $this->providerError($e);
        }
    }

    public function messageStatus(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message_id' => 'nullable|string|max:64',
            'message_ids' => 'nullable|array|min:1|max:100',
            'message_ids.*' => 'string|max:64',
        ]);

        try {
            $client = $this->waapi->client();
            if (! empty($validated['message_ids'])) {
                return ApiResponse::success(['result' => $client->getBulkMessageStatus($validated['message_ids'])]);
            }
            if (! empty($validated['message_id'])) {
                return ApiResponse::success(['result' => $client->getMessageStatus($validated['message_id'])]);
            }

            return ApiResponse::error('VALIDATION_FAILED', 'يرجى تحديد message_id أو message_ids.', Response::HTTP_UNPROCESSABLE_ENTITY);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function logs(): JsonResponse
    {
        $logs = WhatsAppMessageLog::query()
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        return ApiResponse::success(['logs' => $logs]);
    }

    public function webhookSettings(): JsonResponse
    {
        try {
            return ApiResponse::success(['result' => $this->waapi->client()->getWebhookSettings()]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function updateWebhookSettings(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'webhook_url' => 'required|url|max:500',
        ]);

        try {
            return ApiResponse::success([
                'result' => $this->waapi->client()->updateWebhookSettings($validated['webhook_url']),
            ]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    public function contactPresence(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'phone' => 'required|string|max:40',
            'device_id' => 'required|string|max:120',
            'timeout_ms' => 'nullable|integer|min:1000|max:15000',
        ]);

        try {
            $phone = WaapiClient::normalizePhone($validated['phone']);

            return ApiResponse::success([
                'result' => $this->waapi->client()->getContactPresence(
                    $phone,
                    $validated['device_id'],
                    (int) ($validated['timeout_ms'] ?? 5000)
                ),
            ]);
        } catch (ProviderException $e) {
            return $this->providerError($e);
        }
    }

    private function providerError(ProviderException $e): JsonResponse
    {
        $status = $e->getCode() >= 400 && $e->getCode() < 600 ? $e->getCode() : Response::HTTP_BAD_GATEWAY;

        return ApiResponse::error('WAAPI_ERROR', $e->getMessage(), $status);
    }
}
