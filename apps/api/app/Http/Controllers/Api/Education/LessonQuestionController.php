<?php

namespace App\Http\Controllers\Api\Education;

use App\Domain\Billing\Services\ContentAccessPolicy;
use App\Domain\Education\Services\LessonQuestionService;
use App\Http\Controllers\Controller;
use App\Models\Lesson;
use App\Models\LessonQuestion;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** ORG-5: the teacher puts questions at chosen moments of a lesson; the student answers while watching. */
class LessonQuestionController extends Controller
{
    public function __construct(private readonly LessonQuestionService $questions) {}

    public function index(Request $request, string $lessonId, ContentAccessPolicy $policy): JsonResponse
    {
        $lesson = Lesson::with('course')->findOrFail($lessonId);
        /** @var TenantUser $user */
        $user = $request->user();

        if ($user->student) {
            $decision = $policy->canAccessLesson($user, $lesson);

            return $decision->isAllowed()
                ? ApiResponse::success(['questions' => $this->questions->forStudent($lesson, $user->student)])
                : ApiResponse::error($decision->errorCode(), $decision->message(), Response::HTTP_FORBIDDEN, ['reason' => $decision->reason]);
        }
        $this->authorizeStaff($user, $lesson);

        return ApiResponse::success(['questions' => $this->questions->forStaff($lesson)]);
    }

    public function store(Request $request, string $lessonId): JsonResponse
    {
        $lesson = Lesson::with('course')->findOrFail($lessonId);
        $this->authorizeStaff($request->user(), $lesson);
        $data = $request->validate($this->rules('required'));
        $this->questions->assertCorrectOption($data['correct_option'], $data['options']);
        if (LessonQuestion::where('lesson_id', $lesson->id)->count() >= LessonQuestionService::MAX_PER_LESSON) {
            return ApiResponse::error('TOO_MANY_QUESTIONS', 'وصل الدرس للحد الأقصى من الأسئلة.', Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        $question = LessonQuestion::create($data + ['lesson_id' => $lesson->id, 'is_required' => false]);
        AuditLogger::log(action: 'lesson_question.created', entityType: 'LessonQuestion', entityId: $question->id, payload: ['lesson_id' => $lesson->id]);

        return ApiResponse::success(['question' => $question], Response::HTTP_CREATED);
    }

    public function update(Request $request, string $id): JsonResponse
    {
        $question = LessonQuestion::with('lesson.course')->findOrFail($id);
        $this->authorizeStaff($request->user(), $question->lesson);
        $question = $this->questions->update($question, $request->validate($this->rules('sometimes')));
        AuditLogger::log(action: 'lesson_question.updated', entityType: 'LessonQuestion', entityId: $question->id, payload: ['lesson_id' => $question->lesson_id]);

        return ApiResponse::success(['question' => $question->withoutRelations()]);
    }

    public function destroy(Request $request, string $id): JsonResponse
    {
        $question = LessonQuestion::with('lesson.course')->findOrFail($id);
        $this->authorizeStaff($request->user(), $question->lesson);
        $question->delete();
        AuditLogger::log(action: 'lesson_question.deleted', entityType: 'LessonQuestion', entityId: $id, payload: ['lesson_id' => $question->lesson_id]);

        return ApiResponse::success(['deleted' => true]);
    }

    public function results(Request $request, string $lessonId): JsonResponse
    {
        $lesson = Lesson::with('course')->findOrFail($lessonId);
        $this->authorizeStaff($request->user(), $lesson);

        return ApiResponse::success(['results' => $this->questions->results($lesson)]);
    }

    public function answer(Request $request, string $id, ContentAccessPolicy $policy): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();
        if (! $user->student) {
            return ApiResponse::error('NOT_A_STUDENT', 'الإجابة للطلاب فقط.', Response::HTTP_FORBIDDEN);
        }
        $question = LessonQuestion::with('lesson.course')->findOrFail($id);
        $decision = $policy->canAccessLesson($user, $question->lesson);
        if (! $decision->isAllowed()) {
            return ApiResponse::error($decision->errorCode(), $decision->message(), Response::HTTP_FORBIDDEN, ['reason' => $decision->reason]);
        }
        $option = $request->validate(['option' => 'required|integer|min:0'])['option'];

        return ApiResponse::success(['question' => $this->questions->answer($question, $user->student, (int) $option)]);
    }

    private function authorizeStaff(TenantUser $user, Lesson $lesson): void
    {
        ScopeResolver::authorize($user, 'lessons.update', $lesson->course, 'هذا الدرس خارج نطاقك.');
    }

    /** @return array<string, mixed> */
    private function rules(string $presence): array
    {
        return [
            'at_seconds' => [$presence, 'integer', 'min:0', 'max:86400'],
            'prompt' => [$presence, 'string', 'max:1000'],
            'options' => [$presence, 'array', 'list', 'min:2', 'max:6'],
            'options.*' => ['required', 'string', 'max:300', 'distinct'],
            'correct_option' => [$presence, 'integer', 'min:0'],
            'explanation' => ['nullable', 'string', 'max:1000'],
            'is_required' => ['sometimes', 'boolean'],
        ];
    }
}
