<?php

namespace App\Http\Controllers\Api\Communication;

use App\Domain\Integrations\Exceptions\ProviderException;
use App\Domain\Integrations\Waapi\WaapiClient;
use App\Domain\Integrations\Waapi\WaapiSettingsService;
use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\TenantUser;
use App\Models\WhatsAppMessageLog;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Allows teachers/staff to quickly send WhatsApp messages and access codes
 * to their in-scope students using the tenant's WAAPI account (or the shared platform account).
 */
class StudentWhatsAppController extends Controller
{
    public function __construct(
        private readonly WaapiSettingsService $waapi,
    ) {}

    public function send(Request $request, string $studentId, TenantContext $context): JsonResponse
    {
        $student = Student::with('user')->findOrFail($studentId);

        /** @var TenantUser $user */
        $user = $request->user();
        ScopeResolver::authorize($user, 'students.view', $student, 'هذا الطالب خارج نطاق صلاحياتك.');

        $validated = $request->validate([
            'message' => 'required_without:credential_code|nullable|string|max:4096',
            'credential_code' => 'nullable|string|max:120',
            'plain_text_secret' => 'nullable|string|max:120',
            'file' => 'nullable|url|max:1024',
        ]);

        $phone = trim((string) ($student->user?->phone ?? ''));
        if ($phone === '') {
            return ApiResponse::error(
                'STUDENT_PHONE_MISSING',
                'الطالب ليس لديه رقم جوال مسجل.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        if (! $this->waapi->isEnabled()) {
            return ApiResponse::error(
                'WAAPI_NOT_CONFIGURED',
                'خدمة واتساب (WAAPI) غير مفعّلة حالياً.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        $tenant = $context->getTenantOrFail();
        $hasCredential = ! empty($validated['credential_code']) || ! empty($validated['plain_text_secret']);
        $messageText = $this->composeMessage(
            tenantName: (string) $tenant->name,
            studentName: (string) ($student->user?->name ?? 'طالب'),
            message: isset($validated['message']) ? trim((string) $validated['message']) : '',
            credentialCode: isset($validated['credential_code']) ? trim((string) $validated['credential_code']) : '',
            plainTextSecret: isset($validated['plain_text_secret']) ? trim((string) $validated['plain_text_secret']) : ''
        );

        $file = isset($validated['file']) && trim((string) $validated['file']) !== '' ? trim((string) $validated['file']) : null;
        $sanitizedPhone = WaapiClient::normalizePhone($phone);
        $eventKey = $hasCredential ? 'teacher.waapi.credential' : 'teacher.waapi.student';
        // AGENTS §7: never store plaintext secrets or access codes in logs/tables.
        $loggedParams = ['message' => $hasCredential ? '[كود دخول مرسل للطالب]' : $messageText];

        try {
            $client = $this->waapi->client();
            $payload = array_filter([
                'to' => $sanitizedPhone,
                'type' => $file !== null ? 'media' : 'text',
                'message' => $messageText,
                'file' => $file,
            ], static fn ($v) => $v !== null);

            $result = $this->waapi->hasAppKey()
                ? $client->createMessage($payload)
                : $client->sendMessage($payload);

            $providerId = (string) ($result['data']['id'] ?? $result['message_id'] ?? $result['id'] ?? '');
            WhatsAppMessageLog::create([
                'tenant_id' => $tenant->id,
                'recipient_phone' => $sanitizedPhone,
                'recipient_user_id' => $student->user?->id,
                'event_key' => $eventKey,
                'template_name' => $file !== null ? 'media' : 'text',
                'parameters' => $loggedParams,
                'status' => 'sent',
                'provider_message_id' => $providerId !== '' ? $providerId : null,
            ]);

            return ApiResponse::success([
                'sent' => true,
                'message_id' => $providerId !== '' ? $providerId : null,
            ]);
        } catch (ProviderException $e) {
            WhatsAppMessageLog::create([
                'tenant_id' => $tenant->id,
                'recipient_phone' => $sanitizedPhone,
                'recipient_user_id' => $student->user?->id,
                'event_key' => $eventKey,
                'template_name' => $file !== null ? 'media' : 'text',
                'parameters' => $loggedParams,
                'status' => 'failed',
                'error' => $e->getMessage(),
            ]);

            $status = $e->getCode() >= 400 && $e->getCode() < 600 ? $e->getCode() : Response::HTTP_BAD_GATEWAY;

            return ApiResponse::error('WAAPI_ERROR', $e->getMessage(), $status);
        }
    }

    public function sendBulk(Request $request, TenantContext $context): JsonResponse
    {
        $validated = $request->validate([
            'student_ids' => 'required|array|min:1|max:50',
            'student_ids.*' => 'uuid',
            'message' => 'required|string|max:4096',
            'file' => 'nullable|url|max:1024',
        ]);

        if (! $this->waapi->isEnabled()) {
            return ApiResponse::error(
                'WAAPI_NOT_CONFIGURED',
                'خدمة واتساب (WAAPI) غير مفعّلة حالياً.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        /** @var TenantUser $user */
        $user = $request->user();
        $tenant = $context->getTenantOrFail();
        $students = Student::with('user')
            ->whereIn('id', array_values(array_unique($validated['student_ids'])))
            ->get();

        $file = isset($validated['file']) && trim((string) $validated['file']) !== '' ? trim((string) $validated['file']) : null;
        $messageText = trim((string) $validated['message']);
        $useApp = $this->waapi->hasAppKey();
        $client = $this->waapi->client();

        $sent = 0;
        $failed = 0;
        $results = [];

        foreach ($students as $student) {
            $name = (string) ($student->user?->name ?? 'طالب');
            if (! ScopeResolver::canAccess($user, 'students.view', $student)) {
                $failed++;
                $results[] = ['student_id' => $student->id, 'name' => $name, 'status' => 'failed', 'error' => 'هذا الطالب خارج نطاق صلاحياتك.'];

                continue;
            }

            $phone = trim((string) ($student->user?->phone ?? ''));
            if ($phone === '') {
                $failed++;
                $results[] = ['student_id' => $student->id, 'name' => $name, 'status' => 'failed', 'error' => 'لا يوجد رقم جوال مسجل.'];

                continue;
            }

            $sanitizedPhone = WaapiClient::normalizePhone($phone);
            $payload = array_filter([
                'to' => $sanitizedPhone,
                'type' => $file !== null ? 'media' : 'text',
                'message' => $messageText,
                'file' => $file,
            ], static fn ($v) => $v !== null);

            try {
                $res = $useApp ? $client->createMessage($payload) : $client->sendMessage($payload);
                $providerId = (string) ($res['data']['id'] ?? $res['message_id'] ?? $res['id'] ?? '');
                WhatsAppMessageLog::create([
                    'tenant_id' => $tenant->id,
                    'recipient_phone' => $sanitizedPhone,
                    'recipient_user_id' => $student->user?->id,
                    'event_key' => 'teacher.waapi.student',
                    'template_name' => $file !== null ? 'media' : 'text',
                    'parameters' => ['message' => $messageText],
                    'status' => 'sent',
                    'provider_message_id' => $providerId !== '' ? $providerId : null,
                ]);
                $sent++;
                $results[] = ['student_id' => $student->id, 'name' => $name, 'status' => 'sent'];
            } catch (ProviderException $e) {
                WhatsAppMessageLog::create([
                    'tenant_id' => $tenant->id,
                    'recipient_phone' => $sanitizedPhone,
                    'recipient_user_id' => $student->user?->id,
                    'event_key' => 'teacher.waapi.student',
                    'template_name' => $file !== null ? 'media' : 'text',
                    'parameters' => ['message' => $messageText],
                    'status' => 'failed',
                    'error' => $e->getMessage(),
                ]);
                $failed++;
                $results[] = ['student_id' => $student->id, 'name' => $name, 'status' => 'failed', 'error' => $e->getMessage()];
            }
        }

        return ApiResponse::success([
            'sent' => $sent,
            'failed' => $failed,
            'results' => $results,
        ]);
    }

    private function composeMessage(
        string $tenantName,
        string $studentName,
        string $message,
        string $credentialCode,
        string $plainTextSecret
    ): string {
        if ($credentialCode === '') {
            return $message;
        }

        if ($message !== '') {
            $lines = [$message];
            if (! str_contains($message, $credentialCode)) {
                $lines[] = "كود الدخول: {$credentialCode}";
            }
            if ($plainTextSecret !== '' && ! str_contains($message, $plainTextSecret)) {
                $lines[] = "رمز التفعيل: {$plainTextSecret}";
            }

            return implode("\n", $lines);
        }

        $lines = [
            "أهلاً {$studentName}،",
            "تم إصدار كود الدخول الخاص بك في {$tenantName}:",
            "كود الدخول: {$credentialCode}",
        ];
        if ($plainTextSecret !== '') {
            $lines[] = "رمز التفعيل: {$plainTextSecret}";
        }
        $lines[] = 'الكود مخصص لجهاز واحد فقط، احتفظ به في مكان آمن.';

        return implode("\n", $lines);
    }
}
