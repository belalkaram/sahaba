<?php

namespace App\Http\Controllers\Api\Me;

use App\Domain\Assessment\Services\StudentAssessmentFeed;
use App\Http\Controllers\Controller;
use App\Models\Student;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * GET /me/assignments and GET /me/exams (PERF-10): the authenticated student's items across their active
 * enrollments, in one request instead of one per course. Rules live in StudentAssessmentFeed.
 */
class MyAssessmentController extends Controller
{
    public function __construct(private readonly StudentAssessmentFeed $feed) {}

    public function assignments(Request $request): JsonResponse
    {
        $student = $this->student($request);
        if ($student === null) {
            return $this->notAStudent();
        }

        return ApiResponse::paginated($this->feed->assignments($student, $this->filters($request)));
    }

    public function exams(Request $request): JsonResponse
    {
        $student = $this->student($request);
        if ($student === null) {
            return $this->notAStudent();
        }

        return ApiResponse::paginated($this->feed->exams($student, $this->filters($request)));
    }

    private function student(Request $request): ?Student
    {
        /** @var TenantUser $user */
        $user = $request->user();

        return $user->student;
    }

    /** @return array{course_id?: string|null, upcoming?: bool|null, per_page?: int|null} */
    private function filters(Request $request): array
    {
        $validated = $request->validate([
            'course_id' => ['nullable', 'uuid'],
            'upcoming' => ['nullable', 'boolean'],
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:'.StudentAssessmentFeed::MAX_PER_PAGE],
        ]);

        return [
            'course_id' => $validated['course_id'] ?? null,
            'upcoming' => $request->boolean('upcoming'),
            'per_page' => isset($validated['per_page']) ? (int) $validated['per_page'] : null,
        ];
    }

    private function notAStudent(): JsonResponse
    {
        return ApiResponse::error(
            'NOT_A_STUDENT',
            'Only student accounts have their own assignments and exams.',
            Response::HTTP_FORBIDDEN
        );
    }
}
