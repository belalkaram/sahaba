<?php

namespace App\Http\Controllers\Api\Education;

use App\Domain\Attendance\Services\ClassMembership;
use App\Http\Controllers\Controller;
use App\Models\Enrollment;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** OD-32: whether an enrolled student studies a subject online, offline or both. */
class StudyModeController extends Controller
{
    public function update(Request $request, string $id, ClassMembership $membership): JsonResponse
    {
        $enrollment = Enrollment::with('course')->findOrFail($id);
        ScopeResolver::authorize($request->user(), 'enrollments.create', $enrollment->course, 'لا يمكنك تعديل تسجيل خارج نطاقك.');
        $validated = $request->validate(['mode' => ['required', 'string', Rule::in(ClassMembership::MODES)]]);

        $membership->setEnrollmentMode($enrollment, $validated['mode']);

        return ApiResponse::success(['enrollment' => $enrollment->refresh()]);
    }
}
