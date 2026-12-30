<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Platform\Services\TenantLandingService;
use App\Domain\Platform\Services\TenantOwnerService;
use App\Domain\Platform\Services\TenantRemovalService;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/** OD-70: full control over one account: its owners' sign-in details, emptying it, deleting it. */
class TenantControlController extends Controller
{
    private const MESSAGES = [
        'name.*' => 'اكتب الاسم.',
        'email.*' => 'اكتب البريد بشكل صحيح.',
        'password.*' => 'كلمة المرور لا تقل عن ٨ أحرف.',
    ];

    public function __construct(
        private readonly TenantOwnerService $owners,
        private readonly TenantRemovalService $removal,
        private readonly TenantLandingService $landing,
    ) {}

    public function overview(string $id): JsonResponse
    {
        $tenant = Tenant::findOrFail($id);

        return ApiResponse::success($this->owners->overview($tenant) + ['contact' => $this->landing->platformContact($tenant)]);
    }

    public function storeOwner(Request $request, string $id): JsonResponse
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'email' => 'required|email|max:255',
            'password' => 'required|string|min:8',
        ], self::MESSAGES);

        return ApiResponse::success(['owner' => $this->owners->create(Tenant::findOrFail($id), $data, $this->actor($request))], Response::HTTP_CREATED);
    }

    public function updateOwner(Request $request, string $id, string $ownerId): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|required|string|max:255',
            'email' => 'sometimes|required|email|max:255',
            'password' => 'nullable|string|min:8',
            'status' => 'sometimes|string|in:active',
        ], self::MESSAGES);

        return ApiResponse::success(['owner' => $this->owners->update(Tenant::findOrFail($id), $ownerId, $data, $this->actor($request))]);
    }

    public function wipe(Request $request, string $id): JsonResponse
    {
        return $this->remove($request, $id, fn (Tenant $tenant, ?string $actor) => $this->removal->wipeData($tenant, $actor),
            'لم تُمسح البيانات، وبيانات المؤسسة كما كانت. حاول مرة أخرى.');
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        return $this->remove($request, $id, fn (Tenant $tenant, ?string $actor) => $this->removal->delete($tenant, $actor),
            'لم يكتمل الحذف، والمؤسسة موقوفة الآن. أعد المحاولة لإكماله.');
    }

    /** The account code is typed by hand and checked here, so a stray click or a wrong row deletes nothing. */
    private function remove(Request $request, string $id, callable $work, string $failed): JsonResponse
    {
        $tenant = Tenant::findOrFail($id);
        $typed = $request->validate(['confirm_slug' => 'required|string'])['confirm_slug'];
        if (! hash_equals($tenant->slug, trim($typed))) {
            throw ValidationException::withMessages(['confirm_slug' => ['الكود المكتوب لا يطابق كود المؤسسة.']]);
        }

        $timeLimit = (int) ini_get('max_execution_time');
        if ($timeLimit > 0 && $timeLimit < 300) {
            @set_time_limit(300);
        }
        ignore_user_abort(true); // a closed tab must not stop it half-way

        try {
            return ApiResponse::success($work($tenant, $this->actor($request)));
        } catch (Throwable $e) {
            Log::error('Tenant removal failed', ['tenant_id' => $tenant->id, 'exception' => $e::class, 'message' => $e->getMessage()]);

            return ApiResponse::error('TENANT_REMOVAL_FAILED', $failed, Response::HTTP_INTERNAL_SERVER_ERROR);
        }
    }

    private function actor(Request $request): ?string
    {
        return $request->attributes->get('platform_user')?->id;
    }
}
