<?php

namespace App\Http\Controllers\Api\Identity;

use App\Domain\Education\Services\TeacherOverviewService;
use App\Http\Controllers\Controller;
use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;

/** ORG-5: the teachers of an academy. The route asks for `teachers.view`, which has the `tenant` scope only. */
class TeacherController extends Controller
{
    public function index(TeacherOverviewService $teachers): JsonResponse
    {
        return ApiResponse::success(['teachers' => $teachers->list()]);
    }
}
