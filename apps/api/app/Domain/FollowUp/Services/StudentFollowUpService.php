<?php

namespace App\Domain\FollowUp\Services;

use App\Domain\Billing\Services\PaymentReviewScope;
use App\Models\Assignment;
use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\Grade;
use App\Models\Instalment;
use App\Models\OfflineAssessment;
use App\Models\PaymentRequest;
use App\Models\StaffAssignment;
use App\Models\Student;
use App\Models\Subscription;
use App\Models\TenantSetting;
use App\Models\TenantUser;
use App\Support\Authorization\ScopeResolver;
use App\Support\Dialect;
use Carbon\CarbonInterface;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

/**
 * OD-52: what a teaching assistant follows — marks, students whose parents need a call, and money due.
 *
 * Everything is limited to the caller's `grades.view` scope. An assistant assigned to a course (not to a class) also
 * follows the students enrolled in it, but sees only the marks of that course.
 */
class StudentFollowUpService
{
    /** A subscription is "due soon" this many days before it ends, and stays listed this long after. */
    public const DUE_SOON_DAYS = 7;

    public const OVERDUE_WINDOW_DAYS = 60;

    public function __construct(private readonly PaymentReviewScope $payments) {}

    /** @return array<string, mixed> */
    public function summary(TenantUser $user): array
    {
        $today = ScopeResolver::scopeSessions(ClassSession::query(), $user, 'sessions.view')
            ->whereBetween('starts_at', $this->todayRange())
            ->where('status', '!=', 'cancelled');
        $todayRecords = AttendanceRecord::whereIn('session_id', (clone $today)->select('id'));
        $dues = $this->dues($user);

        return [
            'students' => $this->students($user)->where('status', 'active')->count(),
            'sessions_today' => (clone $today)->count(),
            'present_today' => (clone $todayRecords)->whereIn('status', ['present', 'late'])->count(),
            'absent_today' => (clone $todayRecords)->where('status', 'absent')->count(),
            'needs_contact' => $this->needsContact($user)['students']->count(),
            'overdue' => $dues->where('status', 'overdue')->count(),
            'due_soon' => $dues->where('status', 'due_soon')->count(),
            // An assistant reviews payments only after a teacher allowed it (PAY-REV-2).
            'can_review_payments' => $this->payments->canReviewAny($user),
            'pending_payments' => $user->hasPermissionTo('payments.approve')
                ? $this->payments->restrict(PaymentRequest::query()->where('status', 'pending'), $user, 'payments.approve')->count()
                : 0,
        ];
    }

    /** @param  array{search?: string|null, type?: string|null}  $filters */
    public function grades(TenantUser $user, array $filters, int $perPage = 25): LengthAwarePaginator
    {
        $types = ['exam' => 'exam', 'assignment' => 'assignment', 'paper' => 'OfflineAssessment'];
        $page = $this->gradeQuery($user)
            ->with('student.user')
            ->when($filters['type'] ?? null, fn (Builder $q, string $type) => $q->where('gradable_type', $types[$type]))
            ->when($filters['search'] ?? null, function (Builder $q, string $search) {
                $term = '%'.mb_strtolower($search).'%';
                $q->whereHas('student', fn (Builder $s) => $s->where(fn (Builder $w) => $w
                    ->whereRaw('lower(student_code) like ?', [$term])
                    ->orWhereHas('user', fn (Builder $u) => $u->whereRaw('lower(name) like ?', [$term]))));
            })
            ->orderByDesc('graded_at')->orderByDesc('id')
            ->paginate($perPage);

        $titles = $this->titles($page->getCollection());
        $page->setCollection($page->getCollection()->map(fn (Grade $grade) => [
            'id' => $grade->id,
            'student_id' => $grade->student_id,
            'student_name' => $grade->student?->user?->name,
            'student_code' => $grade->student?->student_code,
            'type' => $grade->gradable_type === 'OfflineAssessment' ? 'paper' : $grade->gradable_type,
            'title' => $titles[$grade->gradable_id] ?? null,
            'score' => (float) $grade->score,
            'max_score' => (float) $grade->max_score,
            'percentage' => (float) $grade->percentage,
            'is_published' => $grade->is_published,
            'graded_at' => $grade->graded_at,
        ]));

        return $page;
    }

    /**
     * Active students below the academy's at-risk thresholds, computed live. No marks or no attendance is never a reason.
     *
     * @return array{thresholds: array{score_below: float, attendance_below: float}, students: Collection<int, array<string, mixed>>}
     */
    public function needsContact(TenantUser $user): array
    {
        $scoreBelow = (float) TenantSetting::getValue(TenantSetting::AT_RISK_SCORE_BELOW, 60);
        $attendanceBelow = (float) TenantSetting::getValue(TenantSetting::AT_RISK_ATTENDANCE_BELOW, 75);

        $averages = $this->gradeQuery($user)->toBase()
            ->selectRaw('student_id, avg(percentage) as average, count(*) as total')
            ->groupBy('student_id')->get()->keyBy('student_id');
        $attendance = ScopeResolver::scopeAttendanceRecords(AttendanceRecord::query(), $user, 'attendance.view')->notMadeUp()->toBase()
            ->selectRaw("student_id, count(*) as total, sum(case when status in ('present', 'late') then 1 else 0 end) as attended, sum(case when status = 'absent' then 1 else 0 end) as absent")
            ->groupBy('student_id')->get()->keyBy('student_id');

        $lowScore = $averages->filter(fn ($row) => (float) $row->average < $scoreBelow);
        $lowAttendance = $attendance->filter(fn ($row) => ($row->attended / $row->total) * 100 < $attendanceBelow);

        $students = $this->students($user)
            ->where('status', 'active')
            ->whereIn('id', $lowScore->keys()->merge($lowAttendance->keys())->unique()->values())
            ->with(['user', 'parents.user'])
            ->get()
            ->map(function (Student $student) use ($averages, $attendance, $lowScore, $lowAttendance) {
                $score = $averages->get($student->id);
                $record = $attendance->get($student->id);

                return [
                    ...$this->person($student),
                    'average' => $score ? round((float) $score->average, 1) : null,
                    'grades_count' => (int) ($score->total ?? 0),
                    'attendance_rate' => $record ? round(($record->attended / $record->total) * 100, 1) : null,
                    'absences' => (int) ($record->absent ?? 0),
                    'reasons' => array_values(array_filter([
                        $lowScore->has($student->id) ? 'low_score' : null,
                        $lowAttendance->has($student->id) ? 'low_attendance' : null,
                    ])),
                ];
            })
            // Weak marks first, the weakest at the top.
            ->sortBy(fn (array $row) => [in_array('low_score', $row['reasons'], true) ? 0 : 1, $row['average'] ?? 101])
            ->values();

        return ['thresholds' => ['score_below' => $scoreBelow, 'attendance_below' => $attendanceBelow], 'students' => $students];
    }

    /**
     * Subscriptions with an end date that ended or end soon and were not renewed, plus unpaid instalments.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function dues(TenantUser $user): Collection
    {
        if (! $user->hasPermissionTo('payments.view')) {
            return collect();
        }

        $students = fn () => $this->students($user)->where('status', 'active')->select('id');
        $soon = now()->addDays(self::DUE_SOON_DAYS);
        $with = ['student.user', 'student.parents.user', 'package'];

        // Only the last subscription per student and package counts: a renewed one is not due.
        $subscriptions = Subscription::with($with)
            ->whereIn('student_id', $students())
            ->whereIn('status', ['active', 'expired'])
            ->whereBetween('ends_at', [now()->subDays(self::OVERDUE_WINDOW_DAYS), $soon])
            ->whereNotExists(fn ($q) => $q->selectRaw('1')->from('subscriptions as newer')
                ->whereColumn('newer.student_id', 'subscriptions.student_id')
                ->whereColumn('newer.package_id', 'subscriptions.package_id')
                ->whereIn('newer.status', ['active', 'expired'])
                ->where(fn ($w) => $w->whereNull('newer.ends_at')->orWhereColumn('newer.ends_at', '>', 'subscriptions.ends_at')))
            ->get()
            ->unique(fn (Subscription $s) => $s->student_id.'|'.$s->package_id)
            ->map(fn (Subscription $s) => $this->due($s->id, 'subscription', $s->student, $s->package?->name, (float) $s->package?->price, $s->package?->currency, $s->ends_at));

        $instalments = Instalment::with($with)
            ->whereIn('student_id', $students())
            ->where('status', 'pending')
            ->where('due_at', '<=', $soon->toDateString())
            ->get()
            ->map(fn (Instalment $i) => $this->due($i->id, 'instalment', $i->student, $i->package?->name, (float) $i->amount, $i->currency, $i->due_at->copy()->endOfDay()));

        $awaiting = PaymentRequest::whereIn('student_id', $students())->where('status', 'pending')->pluck('student_id')->flip();

        return collect([...$subscriptions, ...$instalments])
            ->map(fn (array $row) => [...$row, 'payment_under_review' => $awaiting->has($row['student_id'])])
            ->sortBy('due_at')
            ->values();
    }

    /** @return array<string, mixed> */
    private function due(string $id, string $kind, Student $student, ?string $package, float $amount, ?string $currency, CarbonInterface $dueAt): array
    {
        return [
            'id' => $id,
            'kind' => $kind,
            ...$this->person($student),
            'package' => $package,
            'amount' => $amount,
            'currency' => $currency ?? Dialect::currency(),
            'due_at' => $dueAt->toIso8601String(),
            'status' => $dueAt->isPast() ? 'overdue' : 'due_soon',
        ];
    }

    /** @return array<string, mixed> who the student is and which parents to call */
    private function person(Student $student): array
    {
        return [
            'student_id' => $student->id,
            'student_name' => $student->user?->name,
            'student_code' => $student->student_code,
            'student_phone' => $student->user?->phone,
            'parents' => $student->parents->map(fn ($parent) => [
                'name' => $parent->user?->name,
                'phone' => $parent->user?->phone,
                'relation' => $parent->pivot->relation_type,
            ])->values()->all(),
        ];
    }

    /** Students the caller follows: the `grades.view` scope, plus the students of an assistant's assigned courses. */
    private function students(TenantUser $user): Builder
    {
        $courses = $this->assignedCourses($user);

        return Student::query()->where(function (Builder $q) use ($user, $courses) {
            $q->whereIn('id', $this->directStudents($user));
            if ($courses !== []) {
                $q->orWhereIn('id', Enrollment::whereIn('course_id', $courses)->where('status', 'active')->select('student_id'));
            }
        });
    }

    private function directStudents(TenantUser $user): Builder
    {
        return ScopeResolver::scopeStudents(Student::query(), $user, 'grades.view')->select('id');
    }

    private function gradeQuery(TenantUser $user): Builder
    {
        $courses = $this->assignedCourses($user);

        return Grade::query()->where(function (Builder $q) use ($user, $courses) {
            $q->whereIn('student_id', $this->directStudents($user));
            if ($courses !== []) {
                $q->orWhere(fn (Builder $c) => $c
                    ->where('gradable_type', 'exam')
                    ->whereIn('gradable_id', Exam::whereIn('course_id', $courses)->select('id')));
                $q->orWhere(fn (Builder $c) => $c
                    ->where('gradable_type', 'assignment')
                    ->whereIn('gradable_id', Assignment::whereIn('course_id', $courses)->select('id')));
            }
        });
    }

    /** @return list<string> */
    private function assignedCourses(TenantUser $user): array
    {
        if ($user->permissionScope('grades.view') !== 'assigned' || ! $user->staff) {
            return [];
        }

        return StaffAssignment::where('staff_id', $user->staff->id)->where('assignable_type', 'course')->pluck('assignable_id')->all();
    }

    /**
     * @param  Collection<int, Grade>  $grades
     * @return array<string, string|null>
     */
    private function titles(Collection $grades): array
    {
        $titles = [];
        foreach (['exam' => Exam::class, 'assignment' => Assignment::class, 'OfflineAssessment' => OfflineAssessment::class] as $type => $model) {
            $ids = $grades->where('gradable_type', $type)->pluck('gradable_id')->unique();
            if ($ids->isNotEmpty()) {
                $titles += $model::whereIn('id', $ids)->pluck('title', 'id')->all();
            }
        }

        return $titles;
    }

    /** @return array{0: CarbonInterface, 1: CarbonInterface} today in Saudi time */
    private function todayRange(): array
    {
        $now = now('Asia/Riyadh');

        return [$now->copy()->startOfDay()->utc(), $now->copy()->endOfDay()->utc()];
    }
}
