<?php

namespace App\Http\Controllers\Api\Public;

use App\Domain\Identity\Services\AccountMailer;
use App\Domain\Identity\Services\ApplicationNotifier;
use App\Domain\Identity\Services\EmailVerificationService;
use App\Http\Controllers\Controller;
use App\Models\OrganizationApplication;
use App\Models\PlatformSetting;
use App\Models\Tenant;
use App\Support\ApiResponse;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantProvisioningService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

class SchoolRegistrationController extends Controller
{
    protected const RESERVED_SLUGS = [
        'admin',
        'api',
        'platform',
        'app',
        'system',
        'www',
        'demo',
        'auth',
        'public',
        'login',
        'register',
        'root',
        'mail',
        'support',
    ];

    public function __construct(
        protected TenantProvisioningService $provisioningService
    ) {}

    /**
     * Self-service registration for new schools and academies.
     */
    public function register(Request $request): JsonResponse
    {
        // 1. Honeypot check
        if ($request->filled('_hp')) {
            return ApiResponse::error(
                'SPAM_DETECTED',
                'Invalid submission request.',
                Response::HTTP_UNPROCESSABLE_ENTITY
            );
        }

        // 2. Validation
        $validated = $request->validate([
            'school_name' => 'required|string|min:3|max:255',
            'slug' => [
                'required',
                'string',
                'min:3',
                'max:40',
                'regex:/^[a-z0-9][a-z0-9-]*[a-z0-9]$/',
            ],
            'type' => ['nullable', 'string', Rule::in(['individual_teacher', 'organization', 'content_creator', 'school', 'center', 'tutor', 'academy', 'university'])],
            'organization_kind' => ['nullable', 'string', Rule::in(['center', 'academy', 'school', 'institute'])],
            'services' => 'nullable|array',
            'services.*' => 'string|in:online,offline',
            'city' => 'nullable|string|max:100',
            'admin_name' => 'required|string|min:2|max:255',
            'admin_email' => 'required|email|max:255',
            'admin_phone' => 'nullable|string|max:30',
            'password' => 'required|string|min:8',
        ]);

        $slug = strtolower($validated['slug']);

        $rawType = $validated['type'] ?? 'organization';
        if ($rawType === 'content_creator') {
            if (! (bool) PlatformSetting::getValue(PlatformSetting::CREATOR_SIGNUP_ENABLED, false)) {
                return ApiResponse::error(
                    'CREATOR_SIGNUP_DISABLED',
                    'تسجيل صناع المحتوى مغلق حالياً من إدارة المنصة.',
                    Response::HTTP_FORBIDDEN
                );
            }
            if (isset($validated['services']) && in_array('offline', $validated['services'], true)) {
                throw ValidationException::withMessages([
                    'services' => ['بوابة صناع المحتوى تدعم التعليم الأونلاين فقط.'],
                ]);
            }
            $type = 'content_creator';
            $organizationKind = 'content_creator';
            $services = ['online'];
        } elseif (in_array($rawType, ['individual_teacher', 'tutor'], true)) {
            $type = 'individual_teacher';
            $organizationKind = null;
            $services = $validated['services'] ?? ['online', 'offline'];
        } else {
            $type = 'organization';
            $organizationKind = $validated['organization_kind']
                ?? (in_array($rawType, ['center', 'academy', 'school', 'institute'], true) ? $rawType : 'center');
            $services = $validated['services'] ?? ['online', 'offline'];
        }

        // 3. Reserved slug validation
        if (in_array($slug, self::RESERVED_SLUGS, true)) {
            throw ValidationException::withMessages([
                'slug' => ['اسم النطاق هذا محجوز مسبقاً من قبل النظام.'],
            ]);
        }

        // 4. Duplicate slug validation (a pending organization application holds its slug too)
        if (Tenant::where('slug', $slug)->exists()
            || OrganizationApplication::where('slug', $slug)->where('status', 'pending')->exists()) {
            throw ValidationException::withMessages([
                'slug' => ['اسم النطاق مستخدم بالفعل، يرجى اختيار اسم آخر.'],
            ]);
        }

        // The owner must hold the mailbox the account is created with.
        $emailProof = app(EmailVerificationService::class);
        $emailProof->assertVerified($validated['admin_email'], $request->input('email_token'));

        // 4b. OD-26 (F6) & ADR-012 §1 (SEG-8): organizations and content creators enter the review queue first;
        // the platform super admin approves before any tenant is created. Independent teachers activate immediately.
        if (in_array($type, ['organization', 'content_creator'], true)) {
            $trackingCode = Str::random(40);
            $application = OrganizationApplication::create([
                'tracking_hash' => OrganizationApplication::hashTrackingCode($trackingCode),
                'name' => $validated['school_name'],
                'slug' => $slug,
                'organization_kind' => $organizationKind,
                'services' => $services,
                'city' => $validated['city'] ?? null,
                'admin_name' => $validated['admin_name'],
                'admin_email' => $validated['admin_email'],
                'admin_phone' => $validated['admin_phone'] ?? null,
                'password_hash' => Hash::make($validated['password']),
                'status' => 'pending',
            ]);

            AuditLogger::log(
                action: $type === 'content_creator' ? 'creator_application.submitted' : 'organization_application.submitted',
                entityType: 'OrganizationApplication',
                entityId: $application->id,
                payload: ['slug' => $slug, 'organization_kind' => $organizationKind],
                actorType: 'self_registration',
            );

            $emailProof->consume($request->input('email_token'));
            app(ApplicationNotifier::class)->submitted($application, $trackingCode);

            $pendingMessage = $type === 'content_creator'
                ? 'وصلنا طلب تسجيل صانع المحتوى. فريق المنصة يراجعه، وأول ما يتفعّل تقدر تدخل بالإيميل وكلمة المرور اللي اخترتها.'
                : 'وصلنا طلب تسجيل المؤسسة. فريق المنصة يراجعه، وأول ما يتفعّل تقدر تدخل بالإيميل وكلمة المرور اللي اخترتها.';

            return ApiResponse::success([
                'status' => 'pending_review',
                'tracking_code' => $trackingCode,
                'message' => $pendingMessage,
                'application' => [
                    'id' => $application->id,
                    'name' => $application->name,
                    'slug' => $slug,
                    'organization_kind' => $organizationKind,
                ],
                'login_url' => null,
            ], Response::HTTP_ACCEPTED);
        }

        // 5. Provision tenant. Tenant schema migration over a remote DB (Neon) can
        // exceed PHP's default 30s limit; a fatal timeout bypasses the catch/cleanup
        // below and leaves a half-provisioned tenant, so lift the limit here.
        // Only raise a finite limit: under CLI (0 = unlimited) this would cap the whole process.
        $timeLimit = (int) ini_get('max_execution_time');
        if ($timeLimit > 0 && $timeLimit < 300) {
            @set_time_limit(300);
        }
        // Likewise, a closed tab / refresh must not abort provisioning half-way.
        ignore_user_abort(true);

        try {
            $tenant = $this->provisioningService->provision([
                'name' => $validated['school_name'],
                'slug' => $slug,
                'type' => $type,
                'organization_kind' => $organizationKind,
                'services' => $services,
                'city' => $validated['city'] ?? null,
                'contact_phone' => $validated['admin_phone'] ?? null,
                'auth_mode' => 'password',
                'owner' => [
                    'name' => $validated['admin_name'],
                    'email' => $validated['admin_email'],
                    'phone' => $validated['admin_phone'] ?? null,
                    'password' => $validated['password'],
                ],
            ], actorType: 'self_registration');

            $emailProof->consume($request->input('email_token'));
            app(AccountMailer::class)->welcome($validated['admin_email'], $validated['admin_name'], $tenant);

            return ApiResponse::success([
                'status' => 'active',
                'message' => 'تم إنشاء المؤسسة التعليمية بنجاح!',
                'tenant' => [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'slug' => $tenant->slug,
                ],
                'owner' => [
                    'email' => $validated['admin_email'],
                    'name' => $validated['admin_name'],
                ],
                'login_url' => "/login?tenant={$slug}",
            ], Response::HTTP_CREATED);
        } catch (ValidationException $ve) {
            throw $ve;
        } catch (Throwable $e) {
            Log::error('School self-registration failed', [
                'slug' => $slug,
                'exception' => $e::class,
                'message' => $e->getMessage(),
            ]);

            return ApiResponse::error(
                'REGISTRATION_FAILED',
                'تعذر إتمام تسجيل المؤسسة التعليمية. يرجى المحاولة لاحقاً.',
                Response::HTTP_INTERNAL_SERVER_ERROR
            );
        }
    }
}
