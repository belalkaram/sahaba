<?php

namespace App\Http\Controllers\Api\Public;

use App\Domain\Identity\Services\StudentRegistrationService;
use App\Domain\Media\Services\ProfileImageService;
use App\Domain\Platform\Services\TenantLandingService;
use App\Http\Controllers\Api\Billing\PaymentSettingsController;
use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\Package;
use App\Models\Staff;
use App\Support\ApiResponse;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantProfile;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Unauthenticated, tenant-scoped landing data. Only opt-in content is exposed (published + is_public
 * courses, is_public teachers) and only marketing fields — never contact details or user ids.
 */
class PublicAcademyController extends Controller
{
    public function __construct(
        protected ProfileImageService $images,
        protected TenantContext $context,
        protected TenantLandingService $landingService,
    ) {}

    /**
     * Marketing profile of the academy for its public pages.
     *
     * `/tenant/current` also answers without authentication and carries operational fields
     * (contact phone, domains, auth mode, brand settings); public pages use this instead so they
     * cannot expose any of it.
     *
     * Optional `?preview=<token>` returns the draft landing settings when the token is valid
     * (ADR-007). The token is never echoed back; an invalid/missing token silently returns the
     * published settings — no error that would reveal draft existence.
     */
    public function profile(Request $request): JsonResponse
    {
        $tenant = $this->context->getTenantOrFail();
        $logoPath = $tenant->brand_settings['logo_path'] ?? null;

        $previewToken = $request->query('preview');
        $landing = $this->landingService->resolvePublic($tenant, $previewToken ?: null);

        return ApiResponse::success([
            'slug' => $tenant->slug,
            'name' => $tenant->name,
            'type' => $tenant->type,
            'organization_kind' => $tenant->organization_kind,
            'city' => $tenant->city,
            'brand_tagline' => $tenant->brand_tagline,
            'logo_url' => $logoPath
                ? '/api/v1/public/academy/logo?tenant='.$tenant->slug.'&v='.substr(md5($logoPath), 0, 8)
                : $tenant->logo_url,
            'primary_color' => $tenant->primary_color,
            'services' => $tenant->services,
            // The sign-up buttons go when the super admin closes the page they lead to.
            'accepts_registrations' => (bool) $tenant->accepts_registrations && StudentRegistrationService::pageOpen(
                $tenant,
                TenantProfile::learnerProfile($tenant->type) === 'adult' ? 'public.academy.signup' : 'public.register',
            ),
            'is_listed' => (bool) $tenant->is_listed,
            // ADR-013: whether to show the parent portal link.
            'parent_portal' => $tenant->hasFeature('parents'),
            // Platform-set hero labels; a null key means the public page shows its default wording.
            'labels' => $tenant->publicLabels(),
            'landing' => $landing,
        ]);
    }

    public function courses(): JsonResponse
    {
        $courses = $this->listedCourses()->with('teacher.user')->orderByDesc('published_at')->get();

        return ApiResponse::success(['courses' => $courses->map(fn (Course $c) => $this->courseCard($c))->values()]);
    }

    public function course(string $id): JsonResponse
    {
        $course = $this->listedCourses()->with(['teacher.user', 'modules'])->findOrFail($id);

        return ApiResponse::success(['course' => $this->courseCard($course) + [
            'description' => $course->description,
            'modules' => $course->modules->map(fn ($m) => ['title' => $m->title])->values(),
            'lesson_count' => $course->lessons()->count(),
            // ADR-012 §6: what a visitor can buy to open this course, and how they can pay.
            'offers' => $this->offersFor($course),
            'payment_methods' => PaymentSettingsController::current()['accepted_methods'],
        ]]);
    }

    /**
     * Active packages that unlock this course (directly, or all courses / all online content).
     * Price and currency come from the package; the buyer never sends an amount (AUD-5).
     */
    protected function offersFor(Course $course): array
    {
        $keys = ['course:'.$course->id, 'all_courses', 'ONLINE_ACCESS'];

        return Package::query()
            ->where('status', 'active')
            ->whereHas('entitlements', fn ($q) => $q->whereIn('entitlement_key', $keys))
            ->orderBy('price')
            ->get(['id', 'name', 'description', 'price', 'currency', 'billing_cycle', 'duration_months', 'duration_days'])
            ->map(fn (Package $p) => [
                'package_id' => $p->id,
                'name' => $p->name,
                'description' => $p->description,
                'price' => (float) $p->price,
                'currency' => $p->currency ?? 'SAR',
                'billing_cycle' => $p->billing_cycle,
                'duration_months' => $p->duration_months,
                'duration_days' => $p->duration_days,
            ])
            ->values()
            ->all();
    }

    public function teachers(): JsonResponse
    {
        $teachers = $this->listedTeachers()->with('user')->withCount([
            'courses as public_courses_count' => fn ($q) => $q->where('status', 'published')->where('is_public', true),
        ])->get();

        return ApiResponse::success(['teachers' => $teachers->map(fn (Staff $s) => $this->teacherCard($s))->values()]);
    }

    public function teacher(string $id): JsonResponse
    {
        $teacher = $this->listedTeachers()->with('user')->findOrFail($id);
        $courses = $this->listedCourses()->where('teacher_staff_id', $teacher->id)->with('teacher.user')->get();

        return ApiResponse::success(['teacher' => $this->teacherCard($teacher) + [
            'bio' => $teacher->public_bio,
            'courses' => $courses->map(fn (Course $c) => $this->courseCard($c))->values(),
        ]]);
    }

    public function courseImage(string $id)
    {
        return $this->image($this->listedCourses()->findOrFail($id)->cover_path);
    }

    public function teacherImage(string $id)
    {
        return $this->image($this->listedTeachers()->findOrFail($id)->photo_path);
    }

    public function logo()
    {
        $tenant = $this->context->getTenantOrFail();
        $logoPath = $tenant->brand_settings['logo_path'] ?? null;

        return $this->image($logoPath);
    }

    protected function image(?string $path)
    {
        $response = $this->images->response($path, $this->context->getTenantOrFail()->slug);

        return $response ?? ApiResponse::error('IMAGE_NOT_FOUND', 'No image.', Response::HTTP_NOT_FOUND);
    }

    protected function listedCourses()
    {
        return Course::query()->where('status', 'published')->where('is_public', true);
    }

    protected function listedTeachers()
    {
        return Staff::query()->where('is_public', true)->where('status', 'active');
    }

    protected function courseCard(Course $c): array
    {
        $v = $c->cover_path ? substr(md5($c->cover_path), 0, 8) : null;

        return [
            'id' => $c->id,
            'title' => $c->title,
            'level' => $c->level,
            'is_free' => (bool) $c->is_free,
            'summary' => str($c->description ?? '')->limit(160)->toString(),
            'image_url' => $c->cover_path
                ? "/public/academy/courses/{$c->id}/image?tenant=".$this->context->getTenantOrFail()->slug.($v ? "&v={$v}" : '')
                : null,
            'teacher' => $c->teacher && $c->teacher->is_public
                ? ['id' => $c->teacher->id, 'name' => $c->teacher->user?->name]
                : null,
        ];
    }

    protected function teacherCard(Staff $s): array
    {
        $v = $s->photo_path ? substr(md5($s->photo_path), 0, 8) : null;

        return [
            'id' => $s->id,
            'name' => $s->user?->name,
            'headline' => $s->headline,
            'image_url' => $s->photo_path
                ? "/public/academy/teachers/{$s->id}/image?tenant=".$this->context->getTenantOrFail()->slug.($v ? "&v={$v}" : '')
                : null,
            'courses_count' => (int) ($s->public_courses_count ?? 0),
        ];
    }
}
