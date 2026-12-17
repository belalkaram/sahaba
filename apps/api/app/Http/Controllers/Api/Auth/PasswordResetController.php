<?php

namespace App\Http\Controllers\Api\Auth;

use App\Domain\Identity\Services\PasswordResetService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class PasswordResetController extends Controller
{
    public function __construct(private readonly PasswordResetService $service) {}

    /** POST /auth/password/forgot {email} — always succeeds, so it reveals no accounts. */
    public function forgot(Request $request, TenantContext $context): JsonResponse
    {
        $data = $request->validate(['email' => ['required', 'email:rfc', 'max:255']]);
        $this->service->request($context->getTenantOrFail(), $data['email']);

        return ApiResponse::success(['message' => 'لو الإيميل مسجّل عندنا، هيوصلك رمز خلال دقايق.']);
    }

    /** POST /auth/password/reset {email, code, password, password_confirmation} */
    public function reset(Request $request, TenantContext $context): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email:rfc', 'max:255'],
            'code' => ['required', 'digits:6'],
            'password' => ['required', 'string', 'min:8', 'max:100', 'confirmed', 'regex:/[A-Za-z]/', 'regex:/\d/'],
        ], ['password.regex' => 'كلمة المرور يجب أن تحتوي على حروف وأرقام.']);

        return $this->service->reset($context->getTenantOrFail(), $data['email'], $data['code'], $data['password'])
            ? ApiResponse::success(['message' => 'اتغيرت كلمة المرور.'])
            : ApiResponse::error('INVALID_CODE', 'الرمز غلط أو انتهت صلاحيته.', Response::HTTP_UNPROCESSABLE_ENTITY);
    }
}
