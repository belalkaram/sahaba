<?php

namespace App\Domain\Identity\Services;

use App\Domain\Authorization\Services\AuthPayloadBuilder;
use App\Models\ClassSession;
use App\Models\IdentityAccount;
use App\Models\IdentityLink;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Support\Saudi\SaudiRules;
use App\Tenancy\TenantRunner;
use Illuminate\Support\Collection;
use Throwable;

/**
 * ADR-003: what an identity can open. Opening a workspace issues the usual per-tenant token for that tenant's
 * own user, so no permission crosses tenants. Every re-check happens inside the tenant the link points to.
 */
class WorkspaceService
{
    public const TOKEN_NAME = 'identity_workspace';

    public function __construct(private readonly TenantRunner $runner) {}

    /** @return Collection<int, IdentityLink> active links whose tenant is active */
    public function activeLinks(IdentityAccount $identity): Collection
    {
        return IdentityLink::with('tenant')
            ->where('identity_id', $identity->id)
            ->where('status', 'active')
            ->get()
            ->filter(fn (IdentityLink $l) => $l->tenant && $l->tenant->status === 'active')
            ->values();
    }

    /**
     * @return array{error: string}|array{token: string, payload: array<string, mixed>, tenant_slug: string}
     */
    public function openWorkspace(IdentityAccount $identity, IdentityLink $link): array
    {
        $tenant = $link->tenant;
        if ($link->status !== 'active' || $link->identity_id !== $identity->id || ! $tenant || $tenant->status !== 'active') {
            return ['error' => 'WORKSPACE_UNAVAILABLE'];
        }

        return $this->runner->run($tenant, function () use ($identity, $link, $tenant) {
            $user = TenantUser::find($link->tenant_user_id);
            if (! $user || ! $user->isActive()) {
                return ['error' => 'WORKSPACE_UNAVAILABLE'];
            }
            // The phone on the tenant account must still be the verified one; a changed number breaks the link.
            if (SaudiRules::normalizeMobile($user->phone) !== $identity->phone) {
                return ['error' => 'LINK_PHONE_MISMATCH'];
            }
            if (ParentPortalGate::isClosedFor($user, $tenant)) {
                return ['error' => ParentPortalGate::ERROR_CODE];
            }

            $result = TenantToken::createTokenFor($user, self::TOKEN_NAME, (int) config('identity.workspace_token_minutes', 480));

            return [
                'token' => $result['plainTextToken'],
                'tenant_slug' => $tenant->slug,
                'payload' => AuthPayloadBuilder::build($user, $tenant, $result['token']),
            ];
        });
    }

    /** Read-only schedule of the next `$days` days across the identity's staff and student workspaces. */
    public function schedule(IdentityAccount $identity, int $days = 14): array
    {
        $items = [];
        foreach ($this->activeLinks($identity) as $link) {
            if (! in_array($link->persona, ['staff', 'student'], true)) {
                continue;
            }
            try {
                $rows = $this->runner->run($link->tenant, fn () => $this->sessionsFor($link, $days));
            } catch (Throwable $e) {
                report($e);

                continue; // one unreachable tenant must not hide the others
            }
            foreach ($rows as $row) {
                $items[] = $row + ['tenant' => ['id' => $link->tenant->id, 'slug' => $link->tenant->slug, 'name' => $link->tenant->name]];
            }
        }
        usort($items, fn ($a, $b) => strcmp($a['starts_at'], $b['starts_at']));

        return $items;
    }

    /** @return list<array<string, mixed>> */
    private function sessionsFor(IdentityLink $link, int $days): array
    {
        $classIds = [];
        if ($link->persona === 'staff') {
            $staff = Staff::where('user_id', $link->tenant_user_id)->first();
            $classIds = $staff ? SchoolClass::where('teacher_staff_id', $staff->id)->pluck('id')->all() : [];
        } else {
            $student = Student::where('user_id', $link->tenant_user_id)->first();
            $classIds = $student ? $student->classes()->wherePivot('status', 'active')->pluck('classes.id')->all() : [];
        }
        if ($classIds === []) {
            return [];
        }

        return ClassSession::with('schoolClass:id,name')
            ->whereIn('class_id', $classIds)
            ->whereBetween('starts_at', [now(), now()->addDays($days)])
            ->orderBy('starts_at')
            ->get()
            ->map(fn (ClassSession $s) => [
                'id' => $s->id,
                'title' => $s->title,
                'class_name' => $s->schoolClass?->name,
                'starts_at' => $s->starts_at->toIso8601String(),
                'ends_at' => $s->ends_at?->toIso8601String(),
                'status' => $s->status,
            ])->all();
    }
}
