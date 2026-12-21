<?php

namespace App\Http\Controllers\Api\Platform;

use App\Http\Controllers\Controller;
use App\Models\ContactMessage;
use App\Models\PlatformSetting;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PlatformSettingsController extends Controller
{
    /**
     * GET /platform/settings
     */
    public function show(): JsonResponse
    {
        return ApiResponse::success($this->payload());
    }

    /**
     * PUT /platform/settings
     * OD-20 (demo accounts) and ADR-012 §1 / SEG-8 (content-creator sign-up switch). Audited.
     */
    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'demo_login_enabled' => 'sometimes|boolean',
            'creator_signup_enabled' => 'sometimes|boolean',
            'notification_email' => 'sometimes|nullable|email:rfc|max:255',
        ]);

        if ($validated === []) {
            return ApiResponse::error(
                'VALIDATION_FAILED',
                'At least one setting must be provided.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        $actorId = (string) $request->attributes->get('platform_actor_id');
        $actorType = (string) $request->attributes->get('platform_actor_type');

        $map = [
            'demo_login_enabled' => PlatformSetting::DEMO_LOGIN_ENABLED,
            'creator_signup_enabled' => PlatformSetting::CREATOR_SIGNUP_ENABLED,
        ];

        foreach ($map as $field => $key) {
            if (array_key_exists($field, $validated)) {
                PlatformSetting::setValue($key, (bool) $validated[$field], $actorId);
            }
        }

        if (array_key_exists('notification_email', $validated)) {
            PlatformSetting::setValue(PlatformSetting::NOTIFICATION_EMAIL, $validated['notification_email'], $actorId);
        }

        AuditLogger::log(
            action: 'platform.settings.updated',
            entityType: 'PlatformSetting',
            entityId: implode(',', array_keys($validated)),
            payload: $validated,
            actorType: $actorType,
            actorId: $actorId
        );

        return ApiResponse::success($this->payload());
    }

    /**
     * GET /platform/contact-messages
     */
    public function contactMessages(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'per_page' => 'nullable|integer|min:1|max:100',
            'page' => 'nullable|integer|min:1',
        ]);

        $perPage = (int) ($validated['per_page'] ?? 25);
        $paginator = ContactMessage::query()->orderByDesc('created_at')->paginate($perPage);

        return ApiResponse::success([
            'messages' => $paginator->items(),
            'pagination' => [
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
            ],
        ]);
    }

    /**
     * POST /platform/contact-messages/{id}/handled
     */
    public function markHandled(Request $request, int $id): JsonResponse
    {
        $message = ContactMessage::query()->findOrFail($id);
        $message->update(['status' => 'handled', 'handled_at' => now()]);

        AuditLogger::log(
            action: 'contact_message.handled',
            entityType: 'ContactMessage',
            entityId: (string) $message->id,
            actorType: (string) $request->attributes->get('platform_actor_type'),
            actorId: (string) $request->attributes->get('platform_actor_id')
        );

        return ApiResponse::success(['message' => $message]);
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(): array
    {
        return [
            'demo_login_enabled' => (bool) PlatformSetting::getValue(PlatformSetting::DEMO_LOGIN_ENABLED, false),
            'creator_signup_enabled' => (bool) PlatformSetting::getValue(PlatformSetting::CREATOR_SIGNUP_ENABLED, false),
            'notification_email' => PlatformSetting::getValue(PlatformSetting::NOTIFICATION_EMAIL),
        ];
    }
}
