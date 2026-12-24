<?php

namespace App\Domain\Reporting\Services;

use App\Domain\Billing\Services\PaymentReviewScope;
use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Grade;
use App\Models\Meeting;
use App\Models\MeetingAttendance;
use App\Models\PaymentRequest;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;

/**
 * Live numbers for the reports page over a period. Each section needs its own permission and is limited to the
 * caller's scope; a section the caller may not see is null, never zero.
 */
class ReportOverviewService
{
    private const TABLE_LIMIT = 20;

    public function __construct(private readonly PaymentReviewScope $payments) {}

    /**
     * @param  list<string>  $modules  enabled tenant modules
     * @return array<string, mixed>
     */
    public function build(TenantUser $user, array $modules, CarbonInterface $from, CarbonInterface $to): array
    {
        $can = fn (string $permission) => $user->hasPermissionTo($permission) && ! ScopeResolver::isLearnerScope($user->permissionScope($permission));
        $has = fn (string $module) => in_array($module, $modules, true);
        $period = [$from, $to];

        return [
            'students' => $can('students.view') ? $this->students($user, $period) : null,
            'attendance' => $has('offline') && $can('attendance.view') ? $this->attendance($user, $period) : null,
            'live' => $has('online') && $can('meetings.view') ? $this->live($user, $period) : null,
            'grades' => $has('assessment') && $can('grades.view') ? $this->grades($user, $period) : null,
            'payments' => $has('billing') && $can('payments.view') ? $this->payments($user, $period) : null,
            'courses' => $has('online') && $can('courses.view') ? $this->courses($user, $period) : null,
            'classes' => $has('offline') && $can('classes.view') && $can('attendance.view') ? $this->classes($user, $period) : null,
        ];
    }

    /** @return array<string, int> */
    private function students(TenantUser $user, array $period): array
    {
        $scoped = fn () => ScopeResolver::scopeStudents(Student::query(), $user, 'students.view');

        return [
            'total' => $scoped()->count(),
            'active' => $scoped()->where('status', 'active')->count(),
            'new' => $scoped()->whereBetween('created_at', $period)->count(),
        ];
    }

    /** @return array<string, int|float|null> */
    private function attendance(TenantUser $user, array $period): array
    {
        $counts = ScopeResolver::scopeAttendanceRecords(AttendanceRecord::query(), $user, 'attendance.view')
            ->whereIn('session_id', ClassSession::whereBetween('starts_at', $period)->select('id'))
            ->toBase()->selectRaw('status, count(*) as total')->groupBy('status')->pluck('total', 'status');
        $total = (int) $counts->sum();
        $attended = (int) $counts->get('present', 0) + (int) $counts->get('late', 0);

        return [
            'recorded' => $total,
            'present' => (int) $counts->get('present', 0),
            'late' => (int) $counts->get('late', 0),
            'absent' => (int) $counts->get('absent', 0),
            'excused' => (int) $counts->get('excused', 0),
            'rate' => $total > 0 ? round(($attended / $total) * 100, 1) : null,
        ];
    }

    /**
     * Online lives in the period, apart from the hall attendance above.
     *
     * @return array{meetings: int, joins: int}
     */
    private function live(TenantUser $user, array $period): array
    {
        $meetings = Meeting::whereIn('course_id', ScopeResolver::scopeCourses(Course::query(), $user, 'meetings.view')->select('id'))
            ->where('status', '!=', 'cancelled')
            ->whereBetween('start_time', $period)
            ->where('start_time', '<=', now());

        return [
            'meetings' => (clone $meetings)->count(),
            'joins' => MeetingAttendance::whereIn('meeting_id', (clone $meetings)->select('id'))->count(),
        ];
    }

    /** @return array<string, int|float|null> */
    private function grades(TenantUser $user, array $period): array
    {
        $row = Grade::whereIn('student_id', ScopeResolver::scopeStudents(Student::query(), $user, 'grades.view')->select('id'))
            ->whereBetween('graded_at', $period)
            ->toBase()
            ->selectRaw('count(*) as total, avg(percentage) as average')
            ->selectRaw('sum(case when percentage >= 85 then 1 else 0 end) as high')
            ->selectRaw('sum(case when percentage >= 60 and percentage < 85 then 1 else 0 end) as medium')
            ->selectRaw('sum(case when percentage < 60 then 1 else 0 end) as low')
            ->first();

        return [
            'count' => (int) $row->total,
            'average' => $row->average === null ? null : round((float) $row->average, 1),
            'high' => (int) $row->high,
            'medium' => (int) $row->medium,
            'low' => (int) $row->low,
        ];
    }

    /** @return array<string, mixed> */
    private function payments(TenantUser $user, array $period): array
    {
        $scoped = fn () => $this->payments->restrict(PaymentRequest::query(), $user)->whereBetween('submitted_at', $period);

        return [
            // Never summed across currencies.
            'approved' => $scoped()->where('status', 'approved')->toBase()
                ->selectRaw('currency, sum(amount) as amount, count(*) as total')->groupBy('currency')->orderBy('currency')->get()
                ->map(fn ($row) => ['currency' => $row->currency, 'amount' => (float) $row->amount, 'count' => (int) $row->total])->all(),
            'pending_count' => $scoped()->where('status', 'pending')->count(),
            'rejected_count' => $scoped()->where('status', 'rejected')->count(),
        ];
    }

    /** @return list<array<string, mixed>> */
    private function courses(TenantUser $user, array $period): array
    {
        $courses = ScopeResolver::scopeCourses(Course::query(), $user, 'courses.view')
            ->where('status', '!=', 'archived')
            ->with('teacher.user')
            ->withCount([
                'enrollments' => fn (Builder $q) => $q->where('status', 'active'),
                'lessons' => fn (Builder $q) => $q->where('status', 'published'),
                'exams',
            ])
            ->orderByDesc('enrollments_count')->orderBy('title')
            ->limit(self::TABLE_LIMIT)
            ->get();

        $averages = Grade::query()
            ->join('exams', 'exams.id', '=', 'grades.gradable_id')
            ->where('grades.gradable_type', 'exam')
            ->whereIn('exams.course_id', $courses->pluck('id'))
            ->whereBetween('grades.graded_at', $period)
            ->toBase()
            ->selectRaw('exams.course_id, avg(grades.percentage) as average')
            ->groupBy('exams.course_id')
            ->pluck('average', 'course_id');

        return $courses->map(fn (Course $course) => [
            'id' => $course->id,
            'title' => $course->title,
            'teacher' => $course->teacher?->user?->name,
            'students' => (int) $course->enrollments_count,
            'lessons' => (int) $course->lessons_count,
            'exams' => (int) $course->exams_count,
            'exam_average' => isset($averages[$course->id]) ? round((float) $averages[$course->id], 1) : null,
        ])->all();
    }

    /** @return list<array<string, mixed>> */
    private function classes(TenantUser $user, array $period): array
    {
        $classes = ScopeResolver::scopeClasses(SchoolClass::query(), $user, 'classes.view')
            ->withCount('students')
            ->orderByDesc('students_count')->orderBy('name')
            ->limit(self::TABLE_LIMIT)
            ->get();

        $rates = AttendanceRecord::query()
            ->join('sessions', 'sessions.id', '=', 'attendance_records.session_id')
            ->whereIn('sessions.class_id', $classes->pluck('id'))
            ->whereBetween('sessions.starts_at', $period)
            ->toBase()
            ->selectRaw("sessions.class_id, count(*) as total, sum(case when attendance_records.status in ('present', 'late') then 1 else 0 end) as attended")
            ->groupBy('sessions.class_id')->get()->keyBy('class_id');

        return $classes->map(function (SchoolClass $class) use ($rates) {
            $rate = $rates->get($class->id);

            return [
                'id' => $class->id,
                'name' => $class->name,
                'students' => (int) $class->students_count,
                'recorded' => (int) ($rate->total ?? 0),
                'attendance_rate' => $rate ? round(($rate->attended / $rate->total) * 100, 1) : null,
            ];
        })->all();
    }
}
