<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Models\ClassSession;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;

/** Class sessions the caller can see (same scope as `GET /sessions`): how many. */
class SessionsSection implements DashboardSection
{
    public function key(): string
    {
        return 'sessions';
    }

    public function module(): ?string
    {
        return 'offline';
    }

    public function permissions(): array
    {
        return ['sessions.view'];
    }

    public function compute(TenantUser $user): array
    {
        return [
            'total' => ScopeResolver::scopeSessions(ClassSession::query(), $user, 'sessions.view')->count(),
        ];
    }
}
