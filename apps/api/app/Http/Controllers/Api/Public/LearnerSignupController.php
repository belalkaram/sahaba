<?php

namespace App\Http\Controllers\Api\Public;

use App\Domain\Authorization\Services\AuthPayloadBuilder;
use App\Domain\Identity\Devices\LearnerDeviceCheck;
use App\Domain\Identity\Services\AccountMailer;
use App\Domain\Identity\Services\EmailVerificationService;
use App\Domain\Identity\Services\LearnerSignupService;
use App\Domain\Identity\Services\SignUpAlert;
use App\Http\Controllers\Controller;
use App\Models\TenantToken;
use App\Support\ApiResponse;
use App\Support\Phone\InternationalPhone;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * POST /public/learners/signup — adult learner sign-up for a content creator (ADR-012 §3).
 * The tenant comes from the resolved host/header (TenantResolutionMiddleware), never from the body.
 */
class LearnerSignupController extends Controller
{
    public function __construct(protected LearnerSignupService $service) {}

    public function store(Request $request, TenantContext $context): JsonResponse
    {
        $tenant = $context->getTenantOrFail();

        if (! $this->service->isOpen($tenant)) {
            return ApiResponse::error('SIGNUP_NOT_AVAILABLE', 'التسجيل غير متاح لهذا الحساب.', Response::HTTP_FORBIDDEN);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:200'],
            'email' => ['required', 'email:rfc', 'max:255'],
            'phone' => ['nullable', 'string', 'max:30'],
            'country' => ['required', 'string', 'regex:/^[A-Za-z]{2}$/'],
            'password' => ['required', 'string', 'min:8', 'max:100', 'confirmed', 'regex:/[A-Za-z]/', 'regex:/\d/'],
            // ADR-012 §4: the sign-up device is the learner's first device.
            'device_id' => ['required', 'string', 'max:100'],
        ]);

        $phone = null;
        if (! empty($data['phone'])) {
            $phone = InternationalPhone::normalize($data['phone']);
            if ($phone === null) {
                throw ValidationException::withMessages(['phone' => ['رقم الجوال غير صالح. اكتبه بالصيغة الدولية مثل ‎+201001234567.']]);
            }
        }

        $emailProof = app(EmailVerificationService::class);
        $emailProof->assertVerified($data['email'], $request->input('email_token'));

        $student = $this->service->signup([
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'phone' => $phone,
            'country' => strtoupper($data['country']),
            'password' => $data['password'],
        ]);

        $emailProof->consume($request->input('email_token'));
        app(AccountMailer::class)->welcome($student->user->email, $student->user->name, $tenant);
        app(SignUpAlert::class)->joined($tenant, $student->user->name);

        $user = $student->user->load(['roles.permissions', 'student', 'staff', 'parentProfile']);
        if ($refused = app(LearnerDeviceCheck::class)($request, $user, $tenant)) {
            return $refused;
        }
        $tokenResult = TenantToken::createTokenFor($user);

        return ApiResponse::success(array_merge([
            'token' => $tokenResult['plainTextToken'],
            'token_type' => 'Bearer',
            'auth_method' => 'password',
        ], AuthPayloadBuilder::build($user, $tenant, $tokenResult['token'])), Response::HTTP_CREATED);
    }
}
