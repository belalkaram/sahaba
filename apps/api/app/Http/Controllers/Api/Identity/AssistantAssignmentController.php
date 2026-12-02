<?php

namespace App\Http\Controllers\Api\Identity;

use App\Domain\Identity\Services\AssistantAssignmentService;
use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\SchoolClass;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * AUD-9: the teacher who owns a class/course manages its assistants.
 *
 * Routes carry `tenant.can:classes.update` / `tenant.can:courses.update`; each action also proves the
 * resource is in the actor's scope (own for a teacher, tenant for an admin).
 */
class AssistantAssignmentController extends Controller
{
    public function __construct(
        protected AssistantAssignmentService $assignments
    ) {}

    public function indexForClass(Request $request, string $id): JsonResponse
    {
        return $this->index($request, $this->class($request, $id));
    }

    public function storeForClass(Request $request, string $id): JsonResponse
    {
        return $this->store($request, $this->class($request, $id));
    }

    public function destroyForClass(Request $request, string $id, string $staffId): JsonResponse
    {
        return $this->destroy($request, $this->class($request, $id), $staffId);
    }

    public function indexForCourse(Request $request, string $id): JsonResponse
    {
        return $this->index($request, $this->course($request, $id));
    }

    public function storeForCourse(Request $request, string $id): JsonResponse
    {
        return $this->store($request, $this->course($request, $id));
    }

    public function destroyForCourse(Request $request, string $id, string $staffId): JsonResponse
    {
        return $this->destroy($request, $this->course($request, $id), $staffId);
    }

    private function index(Request $request, Model $resource): JsonResponse
    {
        return ApiResponse::success([
            'assistants' => $this->assignments->assigned($resource),
            'candidates' => $this->assignments->candidates($resource),
        ]);
    }

    private function store(Request $request, Model $resource): JsonResponse
    {
        $validated = $request->validate(['staff_id' => 'required|uuid']);

        /** @var TenantUser $user */
        $user = $request->user();
        $created = $this->assignments->assign($resource, $validated['staff_id'], $user);

        return ApiResponse::success(
            ['assistants' => $this->assignments->assigned($resource)],
            $created ? Response::HTTP_CREATED : Response::HTTP_OK
        );
    }

    private function destroy(Request $request, Model $resource, string $staffId): JsonResponse
    {
        /** @var TenantUser $user */
        $user = $request->user();

        if (! $this->assignments->unassign($resource, $staffId, $user)) {
            return ApiResponse::error('ASSISTANT_NOT_ASSIGNED', 'هذا المساعد مو مضاف هنا.', Response::HTTP_NOT_FOUND);
        }

        return ApiResponse::success(['assistants' => $this->assignments->assigned($resource)]);
    }

    private function class(Request $request, string $id): SchoolClass
    {
        $class = SchoolClass::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'classes.update', $class, 'تقدر تدير مساعدين مجموعاتك بس.');

        return $class;
    }

    private function course(Request $request, string $id): Course
    {
        $course = Course::findOrFail($id);
        ScopeResolver::authorize($request->user(), 'courses.update', $course, 'تقدر تدير مساعدين مقرراتك بس.');

        return $course;
    }
}
