<?php

namespace App\Http\Controllers\Api\Identity;

use App\Domain\Identity\Services\OtpService;
use App\Domain\Identity\Services\WorkspaceService;
use App\Http\Controllers\Controller;
use App\Models\IdentityAccount;
use App\Models\IdentityLink;
use App\Models\IdentitySession;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Saudi\SaudiRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

/**
 * ADR-003: the platform-level side of the global identity (sign in with a WhatsApp OTP, accept invitations,
 * list and open workspaces, unified read-only schedule). Closed unless IDENTITY_ENABLED.
 * A workspace is opened with a normal per-tenant token; this session itself opens no tenant data.
 */
class IdentityController extends Controller
{
    public function __construct(private readonly OtpService $otp, private readonly WorkspaceService $workspaces) {}

    /** POST /identity/otp/request {phone} — the answer never says whether the phone is known. */
    public function requestOtp(Request $request): JsonResponse
    {
        $phone = $this->phone($request);
        $outcome = $this->otp->issue($phone, 'login');

        if ($outcome === OtpService::UNAVAILABLE) {
            return ApiResponse::error('OTP_UNAVAILABLE', 'خدمة إرسال الكود غير متاحة حاليًا.', Response::HTTP_SERVICE_UNAVAILABLE);
        }

        return ApiResponse::success(['sent' => true], Response::HTTP_ACCEPTED);
    }

    /** POST /identity/otp/verify {phone, code} → platform session token. */
    public function verifyOtp(Request $request): JsonResponse
    {
        $phone = $this->phone($request);
        $code = (string) $request->validate(['code' => 'required|string|max:12'])['code'];

        if (! $this->otp->verify($phone, $code)) {
            return ApiResponse::error('INVALID_OTP', 'الكود غير صحيح أو انتهت صلاحيته.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $identity = IdentityAccount::firstOrCreate(['phone' => $phone], ['status' => 'active']);
        if ($identity->status !== 'active') {
            return ApiResponse::error('IDENTITY_INACTIVE', 'This identity is suspended.', Response::HTTP_FORBIDDEN);
        }
        $identity->update(['last_login_at' => now()]);

        $plain = Str::random(48);
        IdentitySession::create([
            'identity_id' => $identity->id,
            'token_hash' => hash('sha256', $plain),
            'expires_at' => now()->addMinutes((int) config('identity.session_minutes', 60)),
        ]);
        AuditLogger::log(action: 'identity.signed_in', entityType: 'IdentityAccount', entityId: $identity->id, actorType: 'identity', actorId: $identity->id);

        return ApiResponse::success(['token' => $plain, 'token_type' => 'Bearer', 'phone' => $identity->phone]);
    }

    /** POST /identity/logout */
    public function logout(Request $request): JsonResponse
    {
        $request->attributes->get('identity_session')->delete();

        return ApiResponse::success(['signed_out' => true]);
    }

    /** GET /identity/invitations — invitations addressed to this verified phone. */
    public function invitations(Request $request): JsonResponse
    {
        $identity = $this->identity($request);
        $links = IdentityLink::with('tenant:id,name,slug')->where('phone', $identity->phone)->where('status', 'invited')->latest()->get();

        return ApiResponse::success(['invitations' => $links->map(fn (IdentityLink $l) => $this->linkView($l))->values()]);
    }

    /** POST /identity/invitations/{id}/accept */
    public function accept(Request $request, string $id): JsonResponse
    {
        $identity = $this->identity($request);
        $link = IdentityLink::where('phone', $identity->phone)->where('status', 'invited')->find($id);
        if (! $link) {
            return ApiResponse::error('NOT_FOUND', 'Invitation not found.', Response::HTTP_NOT_FOUND);
        }

        $link->update(['identity_id' => $identity->id, 'status' => 'active', 'accepted_at' => now()]);
        AuditLogger::log(action: 'identity.link.accepted', tenantId: $link->tenant_id, entityType: 'IdentityLink', entityId: $link->id, actorType: 'identity', actorId: $identity->id);

        return ApiResponse::success(['link' => $this->linkView($link->load('tenant:id,name,slug'))]);
    }

    /** POST /identity/invitations/{id}/decline */
    public function decline(Request $request, string $id): JsonResponse
    {
        $identity = $this->identity($request);
        $link = IdentityLink::where('phone', $identity->phone)->where('status', 'invited')->find($id);
        if (! $link) {
            return ApiResponse::error('NOT_FOUND', 'Invitation not found.', Response::HTTP_NOT_FOUND);
        }

        $link->update(['status' => 'revoked', 'revoked_at' => now()]);
        AuditLogger::log(action: 'identity.link.declined', tenantId: $link->tenant_id, entityType: 'IdentityLink', entityId: $link->id, actorType: 'identity', actorId: $identity->id);

        return ApiResponse::success(['declined' => true]);
    }

    /** GET /identity/workspaces */
    public function workspaces(Request $request): JsonResponse
    {
        $links = $this->workspaces->activeLinks($this->identity($request));

        return ApiResponse::success(['workspaces' => $links->map(fn (IdentityLink $l) => $this->linkView($l))->values()]);
    }

    /** POST /identity/workspaces/{linkId}/token — a normal tenant token for that workspace only. */
    public function openWorkspace(Request $request, string $linkId): JsonResponse
    {
        $identity = $this->identity($request);
        $link = IdentityLink::with('tenant')->where('identity_id', $identity->id)->where('status', 'active')->find($linkId);
        if (! $link) {
            return ApiResponse::error('NOT_FOUND', 'Workspace not found.', Response::HTTP_NOT_FOUND);
        }

        $opened = $this->workspaces->openWorkspace($identity, $link);
        if (isset($opened['error'])) {
            return ApiResponse::error($opened['error'], 'تعذّر فتح مساحة العمل هذي.', Response::HTTP_FORBIDDEN);
        }
        AuditLogger::log(action: 'identity.workspace.opened', tenantId: $link->tenant_id, entityType: 'IdentityLink', entityId: $link->id, actorType: 'identity', actorId: $identity->id);

        return ApiResponse::success(array_merge([
            'token' => $opened['token'],
            'token_type' => 'Bearer',
            'auth_method' => 'identity',
            'tenant_slug' => $opened['tenant_slug'],
        ], $opened['payload']));
    }

    /** GET /identity/schedule?days= — read-only, staff and student workspaces. */
    public function schedule(Request $request): JsonResponse
    {
        $days = min(60, max(1, (int) $request->input('days', 14)));

        return ApiResponse::success(['sessions' => $this->workspaces->schedule($this->identity($request), $days)]);
    }

    private function identity(Request $request): IdentityAccount
    {
        return $request->attributes->get('identity');
    }

    private function phone(Request $request): string
    {
        $raw = (string) $request->validate(['phone' => 'required|string|max:30'])['phone'];
        $phone = SaudiRules::normalizeMobile($raw);
        if ($phone === null) {
            throw ValidationException::withMessages(['phone' => ['رقم الجوال غير صحيح.']]);
        }

        return $phone;
    }

    /** @return array<string, mixed> */
    private function linkView(IdentityLink $l): array
    {
        return [
            'id' => $l->id,
            'status' => $l->status,
            'persona' => $l->persona,
            'user_name' => $l->user_name,
            'tenant' => $l->tenant ? ['id' => $l->tenant->id, 'name' => $l->tenant->name, 'slug' => $l->tenant->slug] : null,
        ];
    }
}
