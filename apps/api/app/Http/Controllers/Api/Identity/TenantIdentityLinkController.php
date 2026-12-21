<?php

namespace App\Http\Controllers\Api\Identity;

use App\Domain\Identity\Services\WorkspaceService;
use App\Http\Controllers\Controller;
use App\Models\IdentityLink;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Saudi\SaudiRules;
use App\Tenancy\TenantContext;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * ADR-003 (tenant side): an organization invites one of ITS OWN users to a global identity and revokes the link.
 * Decision 3: it sees its own links only. Nothing here reads or returns another tenant's data.
 * Needs `users.update` (tenant scope). Closed unless IDENTITY_ENABLED.
 */
class TenantIdentityLinkController extends Controller
{
    /** GET /identity/links?user_id= */
    public function index(Request $request, TenantContext $context): JsonResponse
    {
        $query = IdentityLink::where('tenant_id', $context->getTenantOrFail()->id)->latest();
        if ($request->filled('user_id')) {
            $query->where('tenant_user_id', $request->input('user_id'));
        }

        return ApiResponse::success(['links' => $query->get()->map(fn (IdentityLink $l) => $this->view($l))->values()]);
    }

    /** POST /identity/links {user_id} */
    public function store(Request $request, TenantContext $context): JsonResponse
    {
        $tenant = $context->getTenantOrFail();
        $userId = (string) $request->validate(['user_id' => 'required|string'])['user_id'];
        $user = TenantUser::with(['student', 'staff', 'parentProfile'])->find($userId);
        if (! $user) {
            return ApiResponse::error('NOT_FOUND', 'User not found.', Response::HTTP_NOT_FOUND);
        }

        $phone = SaudiRules::normalizeMobile($user->phone);
        if ($phone === null) {
            return ApiResponse::error('PHONE_REQUIRED', 'المستخدم يحتاج رقم جوال سعودي صحيح قبل الدعوة.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        // AUD-11: two accounts with one number inside this organization would make the link ambiguous.
        $sameNumber = TenantUser::whereIn('phone', array_unique([$user->phone, $phone]))->count();
        if ($sameNumber > 1) {
            return ApiResponse::error('PHONE_AMBIGUOUS', 'هذا الرقم مستخدم في أكثر من حساب في المؤسسة.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $actor = $request->user();
        $persona = $user->student ? 'student' : ($user->staff ? 'staff' : ($user->parentProfile ? 'parent' : null));
        if ($persona === null) {
            return ApiResponse::error('PERSONA_REQUIRED', 'هذا الحساب مو طالب ولا كادر ولا ولي أمر.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $link = IdentityLink::where('tenant_id', $tenant->id)->where('tenant_user_id', $user->id)->first();
        if ($link && $link->status !== 'revoked') {
            return ApiResponse::error('ALREADY_INVITED', 'فيه دعوة أو ربط قائم لنفس المستخدم.', Response::HTTP_CONFLICT);
        }

        $fields = [
            'phone' => $phone, 'identity_id' => null, 'user_name' => $user->name, 'persona' => $persona, 'status' => 'invited',
            'invited_by' => $actor?->id, 'invited_by_name' => $actor?->name, 'accepted_at' => null, 'revoked_at' => null,
        ];
        $link = $link
            ? tap($link)->update($fields)
            : IdentityLink::create($fields + ['tenant_id' => $tenant->id, 'tenant_user_id' => $user->id]);

        AuditLogger::log(action: 'identity.link.invited', entityType: 'IdentityLink', entityId: $link->id, payload: ['user_id' => $user->id, 'persona' => $persona]);

        return ApiResponse::success(['link' => $this->view($link)], Response::HTTP_CREATED);
    }

    /** DELETE /identity/links/{id} — cuts this organization off at once; other tenants are untouched. */
    public function destroy(string $id, TenantContext $context): JsonResponse
    {
        $link = IdentityLink::where('tenant_id', $context->getTenantOrFail()->id)->find($id);
        if (! $link || $link->status === 'revoked') {
            return ApiResponse::error('NOT_FOUND', 'Link not found.', Response::HTTP_NOT_FOUND);
        }

        $link->update(['status' => 'revoked', 'revoked_at' => now()]);
        TenantToken::where('user_id', $link->tenant_user_id)->where('name', WorkspaceService::TOKEN_NAME)->delete();
        AuditLogger::log(action: 'identity.link.revoked', entityType: 'IdentityLink', entityId: $link->id);

        return ApiResponse::success(['revoked' => true]);
    }

    /** @return array<string, mixed> */
    private function view(IdentityLink $l): array
    {
        return [
            'id' => $l->id,
            'user_id' => $l->tenant_user_id,
            'user_name' => $l->user_name,
            'persona' => $l->persona,
            'status' => $l->status,
            'invited_by_name' => $l->invited_by_name,
            'accepted_at' => $l->accepted_at?->toIso8601String(),
            'created_at' => $l->created_at?->toIso8601String(),
        ];
    }
}
