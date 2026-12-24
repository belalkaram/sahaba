<?php

namespace App\Console\Commands;

use App\Domain\Communication\NotificationCatalog;
use App\Domain\Communication\NotificationService;
use App\Models\Assignment;
use App\Models\ClassSession;
use App\Models\Enrollment;
use App\Models\Exam;
use App\Models\Instalment;
use App\Models\Meeting;
use App\Models\Subscription;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;
use Illuminate\Console\Command;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * R8-1: time-based notifications (expiring subscriptions, assignments due soon) for every active
 * tenant. Safe to run repeatedly: each subject notifies a user only once (dedupe key).
 */
class NotifyScheduledEvents extends Command
{
    protected $signature = 'lms:notify-scheduled';

    protected $description = 'Send expiring-subscription, assignment-due, instalment, class and exam notifications for all active tenants';

    public function handle(TenantRunner $runner, NotificationService $notifier): int
    {
        foreach (Tenant::where('status', 'active')->get() as $tenant) {
            try {
                $runner->run($tenant, function () use ($notifier, $tenant) {
                    $this->subscriptions($notifier);
                    $this->assignments($notifier);
                    // Nobody can pay while billing is closed, so nobody is asked to (DAC-1, OD-60).
                    if ($tenant->hasFeature('billing')) {
                        $this->instalments($notifier);
                    }
                    $this->classSessions($notifier);
                    $this->meetings($notifier);
                    $this->exams($notifier);
                });
            } catch (Throwable $e) {
                // One broken tenant database must not stop the others.
                Log::warning('Scheduled notifications failed for tenant', ['tenant_id' => $tenant->id, 'error' => $e->getMessage()]);
            }
        }

        return self::SUCCESS;
    }

    private function subscriptions(NotificationService $notifier): void
    {
        Subscription::with('student.user', 'student.parents.user', 'package')
            ->where('status', 'active')
            ->whereBetween('ends_at', [now(), now()->addDays(7)])
            ->get()
            ->each(function (Subscription $subscription) use ($notifier) {
                if (! $subscription->student) {
                    return;
                }

                $notifier->sendToStudent(
                    NotificationCatalog::SUBSCRIPTION_EXPIRING,
                    $subscription->student,
                    ['package' => $subscription->package?->name, 'date' => NotificationCatalog::date($subscription->ends_at)],
                    '/student/subscriptions',
                    dedupeKey: "subscription_expiring:{$subscription->id}"
                );
            });
    }

    private function assignments(NotificationService $notifier): void
    {
        Assignment::query()
            ->where('status', 'published')
            ->whereBetween('due_at', [now(), now()->addDay()])
            ->get()
            ->each(function (Assignment $assignment) use ($notifier) {
                $submitted = $assignment->submissions()->pluck('student_id');

                $users = Enrollment::with('student.user')
                    ->where('course_id', $assignment->course_id)
                    ->where('status', 'active')
                    ->whereNotIn('student_id', $submitted)
                    ->get()
                    ->map(fn ($enrollment) => $enrollment->student?->user);

                $notifier->send(
                    NotificationCatalog::ASSIGNMENT_DUE,
                    $users,
                    ['title' => $assignment->title, 'date' => NotificationCatalog::date($assignment->due_at)],
                    '/student/assignments',
                    "assignment_due:{$assignment->id}"
                );
            });
    }

    private function instalments(NotificationService $notifier): void
    {
        Instalment::with('student.user', 'student.parents.user', 'package', 'subscription')
            ->where('status', 'pending')
            ->whereDate('due_at', '>=', now()->toDateString())
            ->whereDate('due_at', '<=', now()->addDays(3)->toDateString())
            ->get()
            ->each(function (Instalment $instalment) use ($notifier) {
                if (! $instalment->student || $instalment->subscription?->status !== 'active') {
                    return;
                }

                $notifier->sendToStudent(
                    NotificationCatalog::INSTALMENT_DUE_SOON,
                    $instalment->student,
                    ['sequence' => $instalment->sequence, 'package' => $instalment->package?->name ?? '', 'date' => NotificationCatalog::date($instalment->due_at)],
                    '/student/instalments',
                    dedupeKey: "instalment_due_soon:{$instalment->id}"
                );
            });
    }

    /** Class sessions starting within a day. The start time is part of the key, so a moved session reminds again. */
    private function classSessions(NotificationService $notifier): void
    {
        ClassSession::with('schoolClass.students.user')
            ->where('status', 'scheduled')
            ->where('starts_at', '>', now())
            ->where('starts_at', '<=', now()->addDay())
            ->get()
            ->each(function (ClassSession $session) use ($notifier) {
                $users = $session->schoolClass?->students
                    ->filter(fn ($student) => $student->pivot->status === 'active')
                    ->map(fn ($student) => $student->user) ?? [];

                $notifier->send(
                    NotificationCatalog::SESSION_REMINDER,
                    $users,
                    ['title' => $session->title, 'date' => NotificationCatalog::dateTime($session->starts_at)],
                    '/student/attendance',
                    "session_reminder:{$session->id}:{$session->starts_at->getTimestamp()}"
                );
            });
    }

    /** Live online meetings of a course. */
    private function meetings(NotificationService $notifier): void
    {
        Meeting::query()
            ->where('status', 'scheduled')
            ->whereNotNull('course_id')
            ->where('start_time', '>', now())
            ->where('start_time', '<=', now()->addDay())
            ->get()
            ->each(function (Meeting $meeting) use ($notifier) {
                $notifier->send(
                    NotificationCatalog::SESSION_REMINDER,
                    $this->enrolledUsers($meeting->course_id),
                    ['title' => $meeting->title, 'date' => NotificationCatalog::dateTime($meeting->start_time)],
                    '/student/meetings',
                    "meeting_reminder:{$meeting->id}:{$meeting->start_time->getTimestamp()}"
                );
            });
    }

    /** Published exams that open or close within a day; those who already tried are left alone. */
    private function exams(NotificationService $notifier): void
    {
        $soon = [now(), now()->addDay()];

        Exam::query()->visibleToStudents()
            ->where(fn ($q) => $q->whereBetween('opens_at', $soon)->orWhereBetween('closes_at', $soon))
            ->get()
            ->each(function (Exam $exam) use ($notifier, $soon) {
                $opening = $exam->opens_at && $exam->opens_at->between(...$soon);
                $at = $opening ? $exam->opens_at : $exam->closes_at;
                $attempted = $exam->attempts()->pluck('student_id');

                $notifier->send(
                    NotificationCatalog::EXAM_REMINDER,
                    $this->enrolledUsers($exam->course_id, $attempted->all()),
                    ['title' => $exam->title, 'when' => ($opening ? 'يفتح يوم ' : 'يقفل يوم ').NotificationCatalog::dateTime($at)],
                    '/student/exams',
                    'exam_reminder:'.$exam->id.':'.($opening ? 'open' : 'close').':'.$at->getTimestamp()
                );
            });
    }

    /** @param  list<string>  $exceptStudentIds */
    private function enrolledUsers(string $courseId, array $exceptStudentIds = []): Collection
    {
        return Enrollment::with('student.user')
            ->where('course_id', $courseId)
            ->where('status', 'active')
            ->whereNotIn('student_id', $exceptStudentIds)
            ->get()
            ->map(fn ($enrollment) => $enrollment->student?->user)
            ->toBase();
    }
}
