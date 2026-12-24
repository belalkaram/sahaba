<?php

namespace App\Domain\Education\Services;

use App\Models\AssignmentSubmission;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Staff;
use App\Support\AcademyTime;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/** ORG-5: every teacher with subjects, sections and students, in a constant number of queries. */
class TeacherOverviewService
{
    /** @return Collection<int, array<string, mixed>> */
    public function list(): Collection
    {
        $teachers = Staff::query()->with('user:id,name,email,phone')->where('staff_type', 'teacher')
            ->withCount(['classes' => fn ($q) => $q->where('status', 'active')])->get();
        $courses = Course::query()->whereIn('teacher_staff_id', $teachers->pluck('id'))
            ->orderBy('title')->get(['id', 'title', 'status', 'teacher_staff_id'])->groupBy('teacher_staff_id');

        $students = $this->studentCounts();
        $week = AcademyTime::today()->startOfWeek(CarbonImmutable::SUNDAY);
        $sessions = ClassSession::query()->join('classes', 'classes.id', '=', 'sessions.class_id')
            ->whereNotNull('classes.teacher_staff_id')->where('sessions.status', '!=', 'cancelled')
            ->whereBetween('sessions.starts_at', [$week->utc(), $week->addWeek()->subSecond()->utc()])
            ->groupBy('classes.teacher_staff_id')->selectRaw('classes.teacher_staff_id as teacher, count(*) as total')->pluck('total', 'teacher');
        $grading = DB::connection('tenant')->query()->fromSub(AssignmentSubmission::query()->pendingGrading()->select('assignment_id'), 'waiting')
            ->join('assignments', 'assignments.id', '=', 'waiting.assignment_id')
            ->join('courses', 'courses.id', '=', 'assignments.course_id')->whereNotNull('courses.teacher_staff_id')
            ->groupBy('courses.teacher_staff_id')->selectRaw('courses.teacher_staff_id as teacher, count(*) as total')->pluck('total', 'teacher');

        return $teachers->map(fn (Staff $t) => [
            'id' => $t->id,
            'user_id' => $t->user_id,
            'name' => $t->user?->name,
            'phone' => $t->user?->phone,
            'email' => $t->user?->email,
            'status' => $t->status,
            'courses_count' => $courses->get($t->id)?->count() ?? 0,
            'classes_count' => (int) $t->classes_count,
            'students_count' => (int) ($students[$t->id] ?? 0),
            'sessions_this_week' => (int) ($sessions[$t->id] ?? 0),
            'pending_grading' => (int) ($grading[$t->id] ?? 0),
            'courses' => $courses->get($t->id, collect())->map->only(['id', 'title', 'status'])->values(),
        ])->sortBy('name')->values();
    }

    /** Students of the teacher's sections and subjects, each counted once: the same people the teacher sees. */
    private function studentCounts(): Collection
    {
        $db = DB::connection('tenant');
        $links = $db->table('class_students')->join('classes', 'classes.id', '=', 'class_students.class_id')
            ->whereNotNull('classes.teacher_staff_id')->select('classes.teacher_staff_id as teacher', 'class_students.student_id')
            ->union($db->table('enrollments')->join('courses', 'courses.id', '=', 'enrollments.course_id')
                ->whereNotNull('courses.teacher_staff_id')->select('courses.teacher_staff_id as teacher', 'enrollments.student_id'));

        return $db->query()->fromSub($links, 'links')->groupBy('teacher')->selectRaw('teacher, count(*) as total')->pluck('total', 'teacher');
    }
}
