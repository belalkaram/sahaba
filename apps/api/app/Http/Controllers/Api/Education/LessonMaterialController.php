<?php

namespace App\Http\Controllers\Api\Education;

use App\Domain\Billing\Services\ContentAccessPolicy;
use App\Domain\Integrations\Google\Drive\TenantFileStorage;
use App\Http\Controllers\Controller;
use App\Models\Lesson;
use App\Models\LessonMaterial;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Support\Authorization\ScopeResolver;
use App\Tenancy\TenantContext;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class LessonMaterialController extends Controller
{
    public function __construct(private readonly TenantFileStorage $files) {}
    /** Allowed safe educational material extensions (documents, images, archives, audio, video). */
    public const ALLOWED_EXTENSIONS = [
        'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'csv', 'rtf', 'odt', 'ods', 'odp',
        'png', 'jpg', 'jpeg', 'webp', 'gif',
        'zip', 'rar', '7z',
        'mp3', 'wav', 'm4a', 'ogg', 'aac',
        'mp4', 'webm', 'mov',
    ];

    /** 100MB, in kilobytes (Laravel's `max` rule for files). */
    public const MAX_FILE_KB = 102400;

    /**
     * Authorize material management based on course ownership.
     */
    protected function authorizeMaterialManage(TenantUser $user, Lesson $lesson): void
    {
        if (! $user->hasPermissionTo('materials.manage')) {
            throw new AuthorizationException('You do not have permission to manage lesson materials.');
        }

        $scope = ScopeResolver::resolveScope($user, 'materials.manage');
        if ($scope === 'own') {
            if (! $user->staff || $lesson->course->teacher_staff_id !== $user->staff->id) {
                throw new AuthorizationException('You can only manage materials in your own courses.');
            }
        }
    }

    /**
     * Add material to a lesson (file or external link).
     */
    public function store(Request $request, string $lessonId, TenantContext $tenantContext): JsonResponse
    {
        $lesson = Lesson::with('course')->findOrFail($lessonId);

        /** @var TenantUser $user */
        $user = $request->user();
        $this->authorizeMaterialManage($user, $lesson);

        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'kind' => 'required|string|in:file,link',
            // Owner decision 2026-12-01: PDF and Microsoft Office files only, up to 100MB.
            'file' => 'required_if:kind,file|file|max:'.self::MAX_FILE_KB.'|mimes:'.implode(',', self::ALLOWED_EXTENSIONS),
            'url' => 'required_if:kind,link|nullable|url|max:1000',
            'sort_order' => 'nullable|integer',
        ]);

        $storagePath = null;
        $mime = null;
        $size = null;
        $tenant = $tenantContext->getTenantOrFail();

        if ($request->hasFile('file')) {
            $file = $request->file('file');
            $storagePath = $this->files->uploadFile(
                $file,
                $tenant,
                'materials',
                $file->getClientOriginalName(),
                legacyDisk: 'local',
                legacyDir: 'tenants/'.$tenant->slug.'/materials',
            );
            $mime = $file->getMimeType() ?? $file->getClientMimeType();
            $size = $file->getSize();
        }

        $maxOrder = $lesson->materials()->max('sort_order') ?? 0;

        try {
            $material = $lesson->materials()->create([
                'title' => $validated['title'],
                'kind' => $validated['kind'],
                'storage_path' => $storagePath,
                'url' => $validated['url'] ?? null,
                'mime' => $mime,
                'size' => $size,
                'sort_order' => $validated['sort_order'] ?? ($maxOrder + 1),
            ]);
        } catch (\Throwable $e) {
            if ($storagePath !== null) {
                $this->files->delete($storagePath, $tenant, 'local');
            }
            throw $e;
        }

        AuditLogger::log(action: 'material.created', entityType: 'LessonMaterial', entityId: $material->id, payload: [
            'lesson_id' => $lesson->id,
            'course_id' => $lesson->course_id,
            'kind' => $material->kind,
            'mime' => $mime,
            'size' => $size,
        ]);

        return ApiResponse::success(['material' => $material], Response::HTTP_CREATED);
    }

    /**
     * Download or view lesson material (protected by ContentAccessPolicy).
     */
    public function download(Request $request, string $id, ContentAccessPolicy $policy, TenantContext $tenantContext)
    {
        $material = LessonMaterial::with(['lesson.course'])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        // Check content access policy on lesson
        $decision = $policy->canAccessLesson($user, $material->lesson);
        if (! $decision->isAllowed()) {
            if ($user->student) {
                return ApiResponse::error(
                    'ACCESS_REQUIRES_SUBSCRIPTION',
                    'Access to this material requires an active subscription for the course.',
                    Response::HTTP_FORBIDDEN
                );
            }
            throw new AuthorizationException('You are not authorized to download this material.');
        }

        if ($material->kind === 'link' && $material->url) {
            return redirect()->away($material->url);
        }

        $ext = $this->files->extension($material->storage_path);
        $downloadName = $ext !== '' ? $material->title.'.'.$ext : $material->title;
        $response = $this->files->streamResponse(
            $material->storage_path,
            $tenantContext->getTenant(),
            downloadFilename: $downloadName,
            legacyDisk: 'local',
        );

        if ($response === null) {
            return ApiResponse::error('FILE_NOT_FOUND', 'Material file not found on storage.', Response::HTTP_NOT_FOUND);
        }

        return $response;
    }

    /**
     * Delete a lesson material.
     */
    public function destroy(Request $request, string $id, TenantContext $tenantContext): JsonResponse
    {
        $material = LessonMaterial::with(['lesson.course'])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();
        $this->authorizeMaterialManage($user, $material->lesson);

        if ($material->storage_path) {
            $this->files->delete($material->storage_path, $tenantContext->getTenant(), legacyDisk: 'local');
        }

        AuditLogger::log(action: 'material.deleted', entityType: 'LessonMaterial', entityId: $material->id, payload: [
            'lesson_id' => $material->lesson_id,
            'title' => $material->title,
        ]);
        $material->delete();

        return ApiResponse::success(['message' => 'Material deleted successfully.']);
    }
}
