<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Meeting;
use App\Models\SchoolClass;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Database\Eloquent\Builder;

/** The caller's live meetings that have not ended (same scope as `GET /meetings`), soonest first. No join links. */
class UpcomingMeetingsSection implements DashboardSection
{
    public const LIST_LIMIT = 5;

    public function key(): string
    {
        return 'upcoming_meetings';
    }

    public function module(): ?string
    {
        return 'online';
    }

    public function permissions(): array
    {
        return ['meetings.view'];
    }

    public function compute(TenantUser $user): array
    {
        $items = Meeting::query()
            ->whereIn('status', ['scheduled', 'in_progress'])
            ->whereRaw('start_time + make_interval(mins => coalesce(duration_minutes, 60)) > ?', [now()])
            ->when($user->permissionScope('meetings.view') !== 'tenant', fn (Builder $q) => $q->where(fn (Builder $own) => $own
                ->whereIn('course_id', ScopeResolver::scopeCourses(Course::query(), $user, 'meetings.view')->select('courses.id'))
                ->orWhereIn('session_id', ClassSession::whereIn('class_id', ScopeResolver::scopeClasses(SchoolClass::query(), $user, 'meetings.view')->select('classes.id'))->select('id'))
                ->when($user->staff, fn (Builder $h) => $h->orWhere('host_staff_id', $user->staff->id))))
            ->with('course:id,title')
            ->orderBy('start_time')
            ->orderBy('id')
            ->limit(self::LIST_LIMIT)
            ->get(['id', 'course_id', 'title', 'start_time', 'duration_minutes', 'status'])
            ->map(fn (Meeting $meeting) => [
                'id' => $meeting->id,
                'title' => $meeting->title,
                'course_title' => $meeting->course?->title,
                'starts_at' => $meeting->start_time?->toIso8601String(),
                'duration_minutes' => $meeting->duration_minutes,
                'status' => $meeting->status,
            ])
            ->all();

        return ['items' => $items];
    }
}
