<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Models\ClassSession;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Database\Eloquent\Builder;

/**
 * The caller's next sessions (same scope as `GET /sessions`): sessions running now, then scheduled ones from the
 * start of today on, soonest first. A short list with only the fields the dashboard card shows.
 */
class UpcomingSessionsSection implements DashboardSection
{
    public const LIST_LIMIT = 5;

    public function key(): string
    {
        return 'upcoming_sessions';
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
        $items = ScopeResolver::scopeSessions(ClassSession::query(), $user, 'sessions.view')
            ->where(function (Builder $q) {
                $q->where('status', 'in_progress')
                    ->orWhere(fn (Builder $s) => $s->where('status', 'scheduled')->where('starts_at', '>=', now()->startOfDay()));
            })
            ->with(['schoolClass:id,name', 'classroom:id,name'])
            ->orderByRaw("case when status = 'in_progress' then 0 else 1 end")
            ->orderBy('starts_at')
            ->orderBy('id')
            ->limit(self::LIST_LIMIT)
            ->get(['id', 'class_id', 'classroom_id', 'title', 'starts_at', 'status'])
            ->map(fn (ClassSession $session) => [
                'id' => $session->id,
                'title' => $session->title,
                'class_name' => $session->schoolClass?->name,
                'classroom_name' => $session->classroom?->name,
                'starts_at' => $session->starts_at?->toIso8601String(),
                'status' => $session->status,
            ])
            ->all();

        return ['items' => $items];
    }
}
