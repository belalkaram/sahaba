<?php

namespace App\Domain\Assessment\Services;

use App\Models\ExamAttempt;
use App\Models\TenantUser;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * DAC-1: switching the `assessment` module off must not cost a student the exam they are sitting.
 *
 * The only way past a disabled module: a listed route, called by the student who owns the attempt, while the
 * attempt is in progress and its server-side time is not used up. `submit` alone also works after the time is up: it
 * accepts no answers, and the exam page sends it at zero, so it arrives a moment late. Everything else is refused,
 * including starting a new attempt. The attempt is read from the current tenant's database, and the controller still runs its own
 * checks. Queried only when the module is off, so normal requests cost nothing.
 */
class OpenAttemptExemption
{
    public const MODULE = 'assessment';

    private const SUBMIT = 'api.exams.submit';

    /** Shared with assignments and model answers, so only the exam question picture itself is let through. */
    private const QUESTION_IMAGE = 'api.questions.image.show';

    private const ROUTES = [
        'api.exams.active_attempt',
        'api.exams.attempts.show',
        'api.exams.answers.submit',
        'api.exams.heartbeat',
        'api.exams.integrity_events',
        self::SUBMIT,
        self::QUESTION_IMAGE,
    ];

    public function allows(Request $request, string $module): bool
    {
        $name = $request->route()?->getName();
        if ($module !== self::MODULE || ! in_array($name, self::ROUTES, true)) {
            return false;
        }
        if ($name === self::QUESTION_IMAGE && ($request->route('kind') !== 'exams' || $request->query('variant') === 'model_answer')) {
            return false;
        }

        $user = $request->user();
        $studentId = $user instanceof TenantUser ? $user->student?->id : null;
        $ids = array_filter($request->route()->parameters(), fn ($value, $name) => in_array($name, ['courseId', 'id', 'attemptId'], true), ARRAY_FILTER_USE_BOTH);
        if ($studentId === null || ! isset($ids['courseId'], $ids['id'])) {
            return false;
        }
        foreach ($ids as $id) {
            if (! Str::isUuid($id)) {
                return false;
            }
        }

        $attempt = ExamAttempt::with('exam')
            ->where('student_id', $studentId)
            ->where('exam_id', $ids['id'])
            ->where('status', 'in_progress')
            ->whereHas('exam', fn ($q) => $q->where('course_id', $ids['courseId']))
            ->when(isset($ids['attemptId']), fn ($q) => $q->whereKey($ids['attemptId']))
            ->first();

        if ($attempt !== null && $name === self::SUBMIT) {
            return true;
        }

        // No deadline on record means the time cannot be verified: refuse.
        return $attempt !== null && $attempt->expires_at !== null && ! $attempt->isExpired();
    }
}
