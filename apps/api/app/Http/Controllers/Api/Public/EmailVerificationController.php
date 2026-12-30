<?php

namespace App\Http\Controllers\Api\Public;

use App\Domain\Identity\Services\EmailVerificationService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Email proof for the public sign-up forms. The answer is the same whether or not an account uses the
 * address, so it cannot be used to discover accounts.
 */
class EmailVerificationController extends Controller
{
    public function __construct(protected EmailVerificationService $service) {}

    /** POST /public/email-verification/send {email} */
    public function send(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email:rfc', 'max:190']]);

        return match ($this->service->sendCode($data['email'])) {
            'cooldown' => ApiResponse::error('CODE_RECENTLY_SENT', 'أرسلنا رمز قبل شوي. انتظر دقيقة وجرّب مرة ثانية.', Response::HTTP_TOO_MANY_REQUESTS),
            'failed' => ApiResponse::error('EMAIL_SEND_FAILED', 'ما قدرنا نرسل الإيميل الحين. جرّب بعد شوي.', Response::HTTP_SERVICE_UNAVAILABLE),
            default => ApiResponse::success([
                'expires_in' => EmailVerificationService::CODE_TTL_MINUTES * 60,
                'resend_in' => EmailVerificationService::RESEND_COOLDOWN_SECONDS,
            ]),
        };
    }

    /** POST /public/email-verification/confirm {email, code} */
    public function confirm(Request $request): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email:rfc', 'max:190'], 'code' => ['required', 'digits:6']]);
        $token = $this->service->confirm($data['email'], $data['code']);

        return $token
            ? ApiResponse::success(['email_token' => $token])
            : ApiResponse::error('INVALID_CODE', 'الرمز خطأ أو انتهت صلاحيته.', Response::HTTP_UNPROCESSABLE_ENTITY);
    }
}
