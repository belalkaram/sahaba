<?php

namespace App\Http\Controllers\Api\Integration;

use App\Domain\Billing\Services\ContentAccessPolicy;
use App\Domain\Integrations\DTOs\VideoUploadRequest;
use App\Domain\Integrations\Exceptions\ProviderException;
use App\Domain\Integrations\Exceptions\ProviderTimeoutException;
use App\Domain\Integrations\Media\InvalidDriveLinkException;
use App\Domain\Integrations\Media\VideoProviderManager;
use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\Lesson;
use App\Models\MediaAsset;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;

class MediaController extends Controller
{
    /**
     * List registered media assets.
     */
    public function index(Request $request): JsonResponse
    {
        $query = $this->inScope($request, MediaAsset::query()->with(['course', 'lesson']));

        if ($request->has('course_id')) {
            $query->where('course_id', $request->query('course_id'));
        }

        if ($request->has('lesson_id')) {
            $query->where('lesson_id', $request->query('lesson_id'));
        }

        if ($request->has('media_type')) {
            $query->where('media_type', $request->query('media_type'));
        }

        $assets = $query->orderBy('created_at', 'desc')->get();
        $assets->each(fn (MediaAsset $asset) => $this->showAddress($request, $asset));

        return ApiResponse::success(['media_assets' => $assets]);
    }

    /**
     * Register or upload a new media asset.
     */
    public function store(Request $request, VideoProviderManager $providerManager): JsonResponse
    {
        $validated = $request->validate([
            'title' => 'required|string|max:255',
            'provider' => ['nullable', 'string', Rule::in($this->allowedProviders())],
            'external_id' => 'nullable|string|max:1000',
            'media_type' => 'nullable|string|in:video,audio,document',
            'course_id' => 'nullable|uuid|exists:tenant.courses,id',
            'lesson_id' => 'nullable|uuid|exists:tenant.lessons,id',
            'metadata' => 'nullable|array',
            'enable_failover' => 'nullable|boolean',
        ]);

        self::authorizeTarget($request->user(), $validated);

        $uploadRequest = VideoUploadRequest::fromArray($validated);
        $providerName = $validated['provider'] ?? 'google_drive';
        $enableFailover = $this->simulatedProvidersAllowed() && ($validated['enable_failover'] ?? false);

        if ($providerName !== 'mock' && empty($validated['external_id'])) {
            return ApiResponse::error(
                'MEDIA_LINK_REQUIRED',
                'أدخل رابط الفيديو.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        try {
            if ($enableFailover) {
                $priority = [$providerName];
                if ($providerName !== 'mock') {
                    $priority[] = 'mock';
                }
                $response = $providerManager->uploadWithFailover($uploadRequest, $priority);
            } else {
                $provider = $providerManager->provider($providerName);
                $response = $provider->uploadVideo($uploadRequest);
            }
        } catch (InvalidDriveLinkException $e) {
            return ApiResponse::error('INVALID_MEDIA_LINK', $e->getMessage(), Response::HTTP_UNPROCESSABLE_ENTITY);
        } catch (ProviderTimeoutException $e) {
            return ApiResponse::error('PROVIDER_TIMEOUT', $e->getMessage(), Response::HTTP_GATEWAY_TIMEOUT);
        } catch (ProviderException $e) {
            return ApiResponse::error('PROVIDER_ERROR', $e->getMessage(), Response::HTTP_BAD_GATEWAY);
        }

        $media = MediaAsset::create([
            'title' => $validated['title'],
            'provider' => $response->provider,
            'external_media_id' => $response->externalVideoId,
            'media_type' => $validated['media_type'] ?? 'video',
            'embed_url' => $response->embedUrl,
            'playback_url' => $response->playbackUrl,
            'status' => $response->status,
            'course_id' => $validated['course_id'] ?? null,
            'lesson_id' => $validated['lesson_id'] ?? null,
            'size_bytes' => $response->sizeBytes,
            'duration_seconds' => $response->durationSeconds,
            'metadata' => $response->rawPayload,
        ]);

        $this->showAddress($request, $media);

        return ApiResponse::success(['media_asset' => $media], Response::HTTP_CREATED);
    }

    /**
     * Show media asset details.
     */
    public function show(Request $request, string $id): JsonResponse
    {
        $media = $this->inScope($request, MediaAsset::with(['course', 'lesson']))->findOrFail($id);
        $this->showAddress($request, $media);

        return ApiResponse::success(['media_asset' => $media]);
    }

    /**
     * Get embed URL for player with ContentAccessPolicy enforcement.
     */
    public function embedUrl(
        Request $request,
        string $id,
        VideoProviderManager $providerManager,
        ContentAccessPolicy $policy
    ): JsonResponse {
        $media = MediaAsset::with(['course', 'lesson'])->findOrFail($id);

        /** @var TenantUser $user */
        $user = $request->user();

        // Check content access policy on parent lesson or course
        if ($media->lesson) {
            $decision = $policy->canAccessLesson($user, $media->lesson);
            if (! $decision->isAllowed()) {
                return ApiResponse::error(
                    $decision->errorCode(),
                    $decision->message(),
                    Response::HTTP_FORBIDDEN,
                    ['reason' => $decision->reason, 'required_package_ids' => $decision->requiredPackageIds]
                );
            }
        } elseif ($media->course) {
            $decision = $policy->canAccessCourse($user, $media->course);
            if (! $decision->isAllowed()) {
                return ApiResponse::error(
                    $decision->errorCode(),
                    $decision->message(),
                    Response::HTTP_FORBIDDEN,
                    ['reason' => $decision->reason, 'required_package_ids' => $decision->requiredPackageIds]
                );
            }
        }

        if (! $media->lesson && ! $media->course && ! $user->staff) {
            return ApiResponse::error('FORBIDDEN', 'هذا الفيديو غير مرتبط بدرس.', Response::HTTP_FORBIDDEN);
        }

        $provider = $providerManager->provider($media->provider);
        $embedUrl = $provider->getEmbedUrl($media->external_media_id);

        return ApiResponse::success([
            'media_id' => $media->id,
            'external_media_id' => $media->external_media_id,
            'provider' => $media->provider,
            'embed_url' => $embedUrl,
            'status' => $media->status,
        ]);
    }

    /**
     * ADR-008: Drive files are shared by link, so the link is issued only by `embedUrl()` after the access policy.
     * The model hides it; who manages the library sees it.
     */
    private function showAddress(Request $request, MediaAsset $asset): void
    {
        /** @var TenantUser|null $user */
        $user = $request->user();
        if ($user?->staff && $user->hasPermissionTo('media.upload')) {
            $asset->makeVisible(MediaAsset::ADDRESS);
        }
    }

    /** The library of a teacher: videos of the subjects in scope, and those not linked to any subject yet. */
    private function inScope(Request $request, Builder $query): Builder
    {
        $scope = $request->user()->permissionScope('media.view');
        if (in_array($scope, ['tenant', 'branch'], true)) {
            return $query;
        }
        $courses = ScopeResolver::scopeCourses(Course::query(), $request->user(), 'media.view')->select('id');

        return $query->where(fn ($q) => $q->whereIn('course_id', $courses)
            ->orWhereHas('lesson', fn ($l) => $l->whereIn('course_id', $courses))
            ->orWhere(fn ($n) => $n->whereNull('course_id')->whereNull('lesson_id')));
    }

    /** @param array<string, mixed> $data A video goes only into a subject the person may change. */
    public static function authorizeTarget(TenantUser $user, array $data): void
    {
        $lesson = empty($data['lesson_id']) ? null : Lesson::findOrFail($data['lesson_id']);
        foreach (array_unique(array_filter([$data['course_id'] ?? null, $lesson?->course_id])) as $courseId) {
            ScopeResolver::authorize($user, 'media.upload', Course::findOrFail($courseId), 'هذه المادة خارج نطاقك.');
        }
        if ($lesson && ! empty($data['course_id']) && $lesson->course_id !== $data['course_id']) {
            throw ValidationException::withMessages(['lesson_id' => ['هذا الدرس ليس من هذه المادة.']]);
        }
    }

    /**
     * @return array<int, string>
     */
    private function allowedProviders(): array
    {
        return $this->simulatedProvidersAllowed()
            ? ['google_drive', 'vimeo', 'youtube', 'mock']
            : ['google_drive', 'vimeo', 'youtube'];
    }

    private function simulatedProvidersAllowed(): bool
    {
        return app()->environment('testing');
    }
}
