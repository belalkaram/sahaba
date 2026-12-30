<?php

use App\Http\Controllers\Api\AcademicSettingsController;
use App\Http\Controllers\Api\Analytics\AnalyticsInsightsController;
use App\Http\Controllers\Api\Analytics\DashboardController;
use App\Http\Controllers\Api\Analytics\MetricController;
use App\Http\Controllers\Api\Assessment\AssessmentOverviewController;
use App\Http\Controllers\Api\Assessment\AssignmentController;
use App\Http\Controllers\Api\Assessment\AssignmentQuestionController;
use App\Http\Controllers\Api\Assessment\ExamController;
use App\Http\Controllers\Api\Assessment\GradeController;
use App\Http\Controllers\Api\Assessment\GradingInboxController;
use App\Http\Controllers\Api\Assessment\ModelAnswerController;
use App\Http\Controllers\Api\Assessment\QuestionBankController;
use App\Http\Controllers\Api\Assessment\QuestionMediaController;
use App\Http\Controllers\Api\Attendance\AttendanceController;
use App\Http\Controllers\Api\Attendance\BranchController;
use App\Http\Controllers\Api\Attendance\ClassController;
use App\Http\Controllers\Api\Attendance\ClassroomController;
use App\Http\Controllers\Api\Attendance\ClassScheduleController;
use App\Http\Controllers\Api\Attendance\OfflineAssessmentController;
use App\Http\Controllers\Api\Attendance\OfflineHomeworkCheckController;
use App\Http\Controllers\Api\Attendance\OfflineTodayController;
use App\Http\Controllers\Api\Attendance\SessionController;
use App\Http\Controllers\Api\AuditLogController;
use App\Http\Controllers\Api\Auth\LoginController;
use App\Http\Controllers\Api\Auth\LogoutController;
use App\Http\Controllers\Api\Auth\MeController;
use App\Http\Controllers\Api\Auth\ParentLoginController;
use App\Http\Controllers\Api\Auth\PasswordResetController;
use App\Http\Controllers\Api\Auth\SupportExchangeController;
use App\Http\Controllers\Api\Authorization\RoleController;
use App\Http\Controllers\Api\Authorization\UserAccessController;
use App\Http\Controllers\Api\Billing\CashPaymentController;
use App\Http\Controllers\Api\Billing\EntitlementController;
use App\Http\Controllers\Api\Billing\InstalmentController;
use App\Http\Controllers\Api\Billing\PackageController;
use App\Http\Controllers\Api\Billing\PaymentRequestController;
use App\Http\Controllers\Api\Billing\PaymentReviewerController;
use App\Http\Controllers\Api\Billing\PaymentSettingsController;
use App\Http\Controllers\Api\Billing\SubscriptionController;
use App\Http\Controllers\Api\CapacityController;
use App\Http\Controllers\Api\Communication\AnnouncementController;
use App\Http\Controllers\Api\Communication\StudentWhatsAppController;
use App\Http\Controllers\Api\Credential\CredentialController;
use App\Http\Controllers\Api\Dashboard\DashboardSummaryController;
use App\Http\Controllers\Api\Education\CourseController;
use App\Http\Controllers\Api\Education\CourseModuleController;
use App\Http\Controllers\Api\Education\EnrollmentController;
use App\Http\Controllers\Api\Education\LessonController;
use App\Http\Controllers\Api\Education\LessonMaterialController;
use App\Http\Controllers\Api\Education\LessonQuestionController;
use App\Http\Controllers\Api\Education\ProfileImageController;
use App\Http\Controllers\Api\Education\StudentController;
use App\Http\Controllers\Api\Education\StudentUnifiedOverviewController;
use App\Http\Controllers\Api\Education\StudyModeController;
use App\Http\Controllers\Api\Education\VideoEventController;
use App\Http\Controllers\Api\FollowUp\StudentFollowUpController;
use App\Http\Controllers\Api\HealthCheckController;
use App\Http\Controllers\Api\Identity\AssistantAssignmentController;
use App\Http\Controllers\Api\Identity\IdentityController;
use App\Http\Controllers\Api\Identity\LearnerDeviceController;
use App\Http\Controllers\Api\Identity\ParentController;
use App\Http\Controllers\Api\Identity\RegistrationRequestController;
use App\Http\Controllers\Api\Identity\RegistrationReviewerController;
use App\Http\Controllers\Api\Identity\StaffController;
use App\Http\Controllers\Api\Identity\StudentImportController;
use App\Http\Controllers\Api\Identity\TeacherController;
use App\Http\Controllers\Api\Identity\TenantIdentityLinkController;
use App\Http\Controllers\Api\Identity\UserController;
use App\Http\Controllers\Api\Integration\GoogleIntegrationController;
use App\Http\Controllers\Api\Integration\MediaController;
use App\Http\Controllers\Api\Integration\MediaUploadController;
use App\Http\Controllers\Api\Integration\MeetingController;
use App\Http\Controllers\Api\Integration\WaapiIntegrationController;
use App\Http\Controllers\Api\Integration\WebhookController;
use App\Http\Controllers\Api\Me\MyAnnouncementController;
use App\Http\Controllers\Api\Me\MyAssessmentController;
use App\Http\Controllers\Api\Me\MyResourceController;
use App\Http\Controllers\Api\Me\NotificationPreferenceController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\Platform\AccessPolicyController;
use App\Http\Controllers\Api\Platform\OrganizationApplicationController;
use App\Http\Controllers\Api\Platform\PlatformAuthController;
use App\Http\Controllers\Api\Platform\PlatformCapacityController;
use App\Http\Controllers\Api\Platform\PlatformDirectoryController;
use App\Http\Controllers\Api\Platform\PlatformDriveAccountController;
use App\Http\Controllers\Api\Platform\PlatformPaymentController;
use App\Http\Controllers\Api\Platform\PlatformPlanController;
use App\Http\Controllers\Api\Platform\PlatformPricingController;
use App\Http\Controllers\Api\Platform\PlatformSettingsController;
use App\Http\Controllers\Api\Platform\PlatformWaapiController;
use App\Http\Controllers\Api\Platform\RoleTemplateController;
use App\Http\Controllers\Api\Platform\SupportAccessController;
use App\Http\Controllers\Api\Platform\TenantControlController;
use App\Http\Controllers\Api\Platform\TenantController;
use App\Http\Controllers\Api\Public\ContactMessageController;
use App\Http\Controllers\Api\Public\EmailVerificationController;
use App\Http\Controllers\Api\Public\LearnerSignupController;
use App\Http\Controllers\Api\Public\OrganizationApplicationStatusController;
use App\Http\Controllers\Api\Public\PublicAcademyController;
use App\Http\Controllers\Api\Public\PublicConfigController;
use App\Http\Controllers\Api\Public\PublicDirectoryController;
use App\Http\Controllers\Api\Public\PublicRegistrationController;
use App\Http\Controllers\Api\Public\SchoolRegistrationController;
use App\Http\Controllers\Api\Reporting\ReportController;
use App\Http\Controllers\Api\TenantCurrentController;
use App\Http\Controllers\Api\TenantLandingController;
use App\Http\Controllers\Api\TenantNotificationSettingsController;
use App\Http\Controllers\Api\TenantPlanController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| API Routes (v1)
|--------------------------------------------------------------------------
|
| All routes defined here are automatically assigned to the "api" middleware
| group and prefixed with "/api/v1".
|
*/

// Public platform endpoints
Route::get('/health', HealthCheckController::class)->name('api.health');
Route::post('/platform/auth/login', [PlatformAuthController::class, 'login'])
    ->middleware('throttle:auth')
    ->name('api.platform.auth.login');
Route::post('/public/register-school', [SchoolRegistrationController::class, 'register'])
    ->middleware('throttle:auth')
    ->middleware('access.gate:public.register_school')->name('api.public.register_school');
Route::get('/public/organization-applications/status', [OrganizationApplicationStatusController::class, 'show'])
    ->middleware('throttle:auth')
    ->middleware('access.gate:public.register_school.status')->name('api.public.organization_application_status');
// ADR-003 (G-11): global identity. Built but closed: 404 until IDENTITY_ENABLED=true. No tenant header needed.
Route::prefix('identity')->middleware('identity.enabled')->group(function () {
    Route::post('/otp/request', [IdentityController::class, 'requestOtp'])->middleware('throttle:identity-otp')->name('api.identity.otp.request');
    Route::post('/otp/verify', [IdentityController::class, 'verifyOtp'])->middleware('throttle:identity-verify')->name('api.identity.otp.verify');
    Route::middleware('identity.auth')->group(function () {
        Route::post('/logout', [IdentityController::class, 'logout'])->name('api.identity.logout');
        Route::get('/invitations', [IdentityController::class, 'invitations'])->name('api.identity.invitations');
        Route::post('/invitations/{id}/accept', [IdentityController::class, 'accept'])->name('api.identity.invitations.accept');
        Route::post('/invitations/{id}/decline', [IdentityController::class, 'decline'])->name('api.identity.invitations.decline');
        Route::get('/workspaces', [IdentityController::class, 'workspaces'])->name('api.identity.workspaces');
        Route::post('/workspaces/{linkId}/token', [IdentityController::class, 'openWorkspace'])->name('api.identity.workspaces.token');
        Route::get('/schedule', [IdentityController::class, 'schedule'])->name('api.identity.schedule');
    });
});
// Email proof for the sign-up forms: a mailed code, traded for a token the registration request carries.
Route::post('/public/email-verification/send', [EmailVerificationController::class, 'send'])
    ->middleware('throttle:email-code')
    ->name('api.public.email_verification.send');
Route::post('/public/email-verification/confirm', [EmailVerificationController::class, 'confirm'])
    ->middleware('throttle:email-code')
    ->name('api.public.email_verification.confirm');
Route::get('/public/config', [PublicConfigController::class, 'show'])
    ->name('api.public.config');
Route::get('/public/directory/teachers', [PublicDirectoryController::class, 'teachers'])
    ->middleware('throttle:60,1')
    ->name('api.public.directory.teachers');
Route::get('/public/directory/academies', [PublicDirectoryController::class, 'academies'])
    ->middleware('throttle:60,1')
    ->name('api.public.directory.academies');
Route::get('/public/stats', [PublicDirectoryController::class, 'stats'])
    ->middleware('throttle:60,1')
    ->name('api.public.stats');
Route::get('/public/registration/options', [PublicRegistrationController::class, 'options'])
    ->middleware('access.gate:public.register')->name('api.public.registration.options');
Route::get('/public/registration/academies', [PublicRegistrationController::class, 'directory'])
    ->middleware('throttle:60,1')
    ->name('api.public.registration.academies');
Route::post('/public/registration', [PublicRegistrationController::class, 'store'])
    ->middleware('throttle:auth')
    ->middleware('access.gate:public.register')->name('api.public.registration.store');
Route::get('/public/registration/status', [PublicRegistrationController::class, 'status'])
    ->middleware('throttle:auth')
    ->middleware('access.gate:public.register.status')->name('api.public.registration.status');
Route::post('/public/contact', [ContactMessageController::class, 'store'])
    ->middleware('throttle:auth')
    ->middleware('access.gate:public.contact')->name('api.public.contact');
Route::get('/public/pricing', [PlatformPricingController::class, 'publicPricing'])
    ->name('api.public.pricing');

// Platform Administration (Global endpoints) — protected by platform.auth (R0-1, R1-A9)
Route::middleware(['platform.auth', 'access.gate'])->group(function () {
    Route::get('/platform/auth/me', [PlatformAuthController::class, 'me'])->name('api.platform.auth.me');
    Route::post('/platform/auth/logout', [PlatformAuthController::class, 'logout'])->name('api.platform.auth.logout');
    Route::post('/platform/support-sessions/{id}/end', [PlatformAuthController::class, 'endSupportSession'])->middleware('platform.can:support.access')->name('api.platform.support_sessions.end');
    Route::get('/platform/support-sessions', [TenantController::class, 'supportSessions'])->middleware('platform.can:support.access')->name('api.platform.support_sessions.index');
    Route::post('/platform/support-sessions', [SupportAccessController::class, 'generateToken'])->middleware('platform.can:support.access')->name('api.platform.support_sessions.create');
    Route::get('/platform/metrics', [TenantController::class, 'metrics'])->middleware('platform.can:tenants.view')->name('api.platform.metrics');
    Route::post('/platform/metrics/refresh', [TenantController::class, 'refreshMetrics'])->middleware('platform.can:tenants.view')->name('api.platform.metrics.refresh');
    // DAC-4 (ADR-014): the super admin's console. A named account; saving also needs the password typed recently.
    Route::post('/platform/auth/confirm', [PlatformAuthController::class, 'confirm'])->middleware(['platform.person', 'throttle:10,1'])->name('api.platform.auth.confirm');
    Route::prefix('platform/access')->middleware('platform.person')->group(function () {
        Route::get('/registry', [AccessPolicyController::class, 'registry'])->middleware('platform.can:access.view')->name('api.platform.access.registry');
        Route::get('/', [AccessPolicyController::class, 'show'])->middleware('platform.can:access.view')->name('api.platform.access.show');
        Route::get('/roles', [RoleTemplateController::class, 'index'])->middleware('platform.can:access.view')->name('api.platform.access.roles.index');
        Route::put('/roles/{role}', [RoleTemplateController::class, 'update'])->middleware(['platform.can:access.manage', 'platform.person:recent'])->name('api.platform.access.roles.update');
        Route::get('/changes', [AccessPolicyController::class, 'changes'])->middleware('platform.can:access.view')->name('api.platform.access.changes');
        Route::post('/preview', [AccessPolicyController::class, 'preview'])->middleware('platform.can:access.manage')->name('api.platform.access.preview');
        Route::post('/apply', [AccessPolicyController::class, 'apply'])->middleware(['platform.can:access.manage', 'platform.person:recent'])->name('api.platform.access.apply');
        Route::post('/changes/{id}/preview', [AccessPolicyController::class, 'previewRevert'])->whereNumber('id')->middleware('platform.can:access.manage')->name('api.platform.access.changes.preview');
        Route::post('/changes/{id}/revert', [AccessPolicyController::class, 'revert'])->whereNumber('id')->middleware(['platform.can:access.manage', 'platform.person:recent'])->name('api.platform.access.changes.revert');
    });
    // ADR-009: platform Google Drive storage pool
    Route::get('/platform/drive-accounts', [PlatformDriveAccountController::class, 'index'])->middleware('platform.can:storage.manage')->name('api.platform.drive_accounts.index');
    Route::get('/platform/drive-accounts/connect', [PlatformDriveAccountController::class, 'connect'])->middleware('throttle:10,1')->middleware('platform.can:storage.manage')->name('api.platform.drive_accounts.connect');
    Route::put('/platform/drive-accounts/{id}', [PlatformDriveAccountController::class, 'update'])->whereUuid('id')->middleware('platform.can:storage.manage')->name('api.platform.drive_accounts.update');
    Route::post('/platform/drive-accounts/{id}/refresh-quota', [PlatformDriveAccountController::class, 'refreshQuota'])->whereUuid('id')->middleware('throttle:30,1')->middleware('platform.can:storage.manage')->name('api.platform.drive_accounts.refresh_quota');
    Route::delete('/platform/drive-accounts/{id}', [PlatformDriveAccountController::class, 'destroy'])->whereUuid('id')->middleware('platform.can:storage.manage')->name('api.platform.drive_accounts.destroy');
    Route::get('/platform/settings', [PlatformSettingsController::class, 'show'])->middleware('platform.can:settings.manage')->name('api.platform.settings.show');
    Route::put('/platform/settings', [PlatformSettingsController::class, 'update'])->middleware('platform.can:settings.manage')->name('api.platform.settings.update');
    Route::get('/platform/waapi/settings', [PlatformWaapiController::class, 'settings'])->middleware('platform.can:messaging.manage')->name('api.platform.waapi.settings');
    Route::put('/platform/waapi/settings', [PlatformWaapiController::class, 'updateSettings'])->middleware('platform.can:messaging.manage')->name('api.platform.waapi.settings.update');
    Route::delete('/platform/waapi/settings', [PlatformWaapiController::class, 'destroySettings'])->middleware('platform.can:messaging.manage')->name('api.platform.waapi.settings.destroy');
    Route::get('/platform/waapi/devices', [PlatformWaapiController::class, 'devices'])->middleware('platform.can:messaging.manage')->name('api.platform.waapi.devices');
    Route::get('/platform/waapi/recipients', [PlatformWaapiController::class, 'recipients'])->middleware('platform.can:messaging.manage')->name('api.platform.waapi.recipients');
    Route::post('/platform/waapi/messages/send', [PlatformWaapiController::class, 'sendMessage'])->middleware('throttle:30,1')->middleware('platform.can:messaging.manage')->name('api.platform.waapi.messages.send');
    Route::get('/platform/contact-messages', [PlatformSettingsController::class, 'contactMessages'])->middleware('platform.can:inbox.manage')->name('api.platform.contact_messages.index');
    Route::post('/platform/contact-messages/{id}/handled', [PlatformSettingsController::class, 'markHandled'])->whereNumber('id')->middleware('platform.can:inbox.manage')->name('api.platform.contact_messages.handled');

    Route::prefix('tenants')->group(function () {
        Route::get('/', [TenantController::class, 'index'])->middleware('platform.can:tenants.view')->name('api.platform.tenants.index');
        Route::post('/', [TenantController::class, 'store'])->middleware('platform.can:tenants.manage')->name('api.platform.tenants.store');
        Route::get('/{id}', [TenantController::class, 'show'])->middleware('platform.can:tenants.view')->name('api.platform.tenants.show');
        Route::put('/{id}', [TenantController::class, 'update'])->middleware('platform.can:tenants.manage')->name('api.platform.tenants.update');
        Route::post('/{id}/suspend', [TenantController::class, 'suspend'])->middleware('platform.can:tenants.manage')->name('api.platform.tenants.suspend');
        Route::post('/{id}/activate', [TenantController::class, 'activate'])->middleware('platform.can:tenants.manage')->name('api.platform.tenants.activate');
        Route::post('/{id}/convert-to-organization', [TenantController::class, 'convertToOrganization'])->middleware('platform.can:tenants.manage')->name('api.platform.tenants.convert_to_organization');

        // OD-70: owners' sign-in details, emptying and deleting. A named account whose password was just typed.
        Route::get('/{id}/overview', [TenantControlController::class, 'overview'])->whereUuid('id')->middleware('platform.can:tenants.manage')->name('api.platform.tenants.overview');
        Route::post('/{id}/owners', [TenantControlController::class, 'storeOwner'])->whereUuid('id')->middleware(['platform.can:tenants.manage', 'platform.person:recent'])->name('api.platform.tenants.owners.store');
        Route::put('/{id}/owners/{ownerId}', [TenantControlController::class, 'updateOwner'])->whereUuid(['id', 'ownerId'])->middleware(['platform.can:tenants.manage', 'platform.person:recent'])->name('api.platform.tenants.owners.update');
        Route::post('/{id}/wipe-data', [TenantControlController::class, 'wipe'])->whereUuid('id')->middleware(['platform.can:tenants.delete', 'platform.person:recent'])->name('api.platform.tenants.wipe');
        Route::delete('/{id}', [TenantControlController::class, 'destroy'])->whereUuid('id')->middleware(['platform.can:tenants.delete', 'platform.person:recent'])->name('api.platform.tenants.destroy');

        // Support Access — returns a one-time exchange code (R0-5), not the token directly
        Route::post('/{id}/support-access', [SupportAccessController::class, 'generateToken'])->middleware('platform.can:support.access')->name('api.platform.tenants.support_access');
    });

    // Platform Centralized Audit Logs
    Route::get('/platform/audit-logs', [App\Http\Controllers\Api\Platform\AuditLogController::class, 'index'])->middleware('platform.can:audit.view')->name('api.platform.audit_logs.index');

    // Platform Directory (PS-2, F-1)
    Route::get('/platform/directory/teachers', [PlatformDirectoryController::class, 'index'])->middleware('platform.can:directory.manage')->name('api.platform.directory.index');
    Route::get('/platform/directory/academies', [PlatformDirectoryController::class, 'academies'])->middleware('platform.can:directory.manage')->name('api.platform.directory.academies');
    Route::post('/platform/directory/academies/{id}/toggle', [PlatformDirectoryController::class, 'toggleAcademy'])->middleware('platform.can:directory.manage')->name('api.platform.directory.academies.toggle');
    Route::post('/platform/directory/teachers/{id}/toggle-featured', [PlatformDirectoryController::class, 'toggleFeatured'])->whereNumber('id')->middleware('platform.can:directory.manage')->name('api.platform.directory.toggle_featured');

    // Platform Payments Review Inbox & Reports (OD-27, ADR-004)
    Route::get('/platform/payments', [PlatformPaymentController::class, 'index'])->middleware('platform.can:payments.view')->name('api.platform.payments.index');
    Route::get('/platform/payments/reports', [PlatformPaymentController::class, 'reports'])->middleware('platform.can:payments.view')->name('api.platform.payments.reports');
    Route::get('/platform/payments/{tenantId}/{paymentId}', [PlatformPaymentController::class, 'show'])->middleware('platform.can:payments.view')->name('api.platform.payments.show');
    Route::get('/platform/payments/{tenantId}/{paymentId}/proof', [PlatformPaymentController::class, 'proof'])->middleware('platform.can:payments.view')->name('api.platform.payments.proof');
    Route::post('/platform/payments/{tenantId}/{paymentId}/approve', [PlatformPaymentController::class, 'approve'])->middleware('platform.can:payments.review')->name('api.platform.payments.approve');
    Route::post('/platform/payments/{tenantId}/{paymentId}/reject', [PlatformPaymentController::class, 'reject'])->middleware('platform.can:payments.review')->name('api.platform.payments.reject');

    // ADR-012 §5 (SEG-6): platform plan per tenant (monthly / lifetime) and invoices
    Route::get('/platform/plans', [PlatformPlanController::class, 'index'])->middleware('platform.can:plans.view')->name('api.platform.plans.index');
    Route::put('/platform/tenants/{id}/plan', [PlatformPlanController::class, 'setPlan'])->whereUuid('id')->middleware('platform.can:plans.manage')->name('api.platform.plans.set');
    Route::get('/platform/invoices', [PlatformPlanController::class, 'invoices'])->middleware('platform.can:plans.view')->name('api.platform.invoices.index');
    Route::get('/platform/invoices/{id}/proof', [PlatformPlanController::class, 'proof'])->whereUuid('id')->middleware('platform.can:plans.view')->name('api.platform.invoices.proof');
    Route::post('/platform/invoices/{id}/mark-paid', [PlatformPlanController::class, 'markPaid'])->whereUuid('id')->middleware('platform.can:plans.manage')->name('api.platform.invoices.mark_paid');
    Route::post('/platform/invoices/{id}/return', [PlatformPlanController::class, 'returnInvoice'])->whereUuid('id')->middleware('platform.can:plans.manage')->name('api.platform.invoices.return');

    // ADR-006 (CAP-1): academy capacity, granted by the super admin only
    // F6 / OD-26: organization sign-ups reviewed before a tenant exists
    Route::get('/platform/organization-applications', [OrganizationApplicationController::class, 'index'])->middleware('platform.can:applications.view')->name('api.platform.organization_applications.index');
    Route::post('/platform/organization-applications/{id}/approve', [OrganizationApplicationController::class, 'approve'])->whereUuid('id')->middleware('platform.can:applications.review')->name('api.platform.organization_applications.approve');
    Route::post('/platform/organization-applications/{id}/reject', [OrganizationApplicationController::class, 'reject'])->whereUuid('id')->middleware('platform.can:applications.review')->name('api.platform.organization_applications.reject');
    Route::get('/platform/capacity/requests', [PlatformCapacityController::class, 'requests'])->middleware('platform.can:capacity.view')->name('api.platform.capacity.requests');
    Route::get('/platform/capacity/requests/{id}/proof', [PlatformCapacityController::class, 'proof'])->middleware('platform.can:capacity.view')->name('api.platform.capacity.proof');
    Route::post('/platform/capacity/requests/{id}/approve', [PlatformCapacityController::class, 'approve'])->middleware('platform.can:capacity.manage')->name('api.platform.capacity.approve');
    Route::post('/platform/capacity/requests/{id}/reject', [PlatformCapacityController::class, 'reject'])->middleware('platform.can:capacity.manage')->name('api.platform.capacity.reject');
    Route::get('/platform/capacity/tenants', [PlatformCapacityController::class, 'tenants'])->middleware('platform.can:capacity.view')->name('api.platform.capacity.tenants');
    Route::get('/platform/capacity/tenants/{id}', [PlatformCapacityController::class, 'tenant'])->whereUuid('id')->middleware('platform.can:capacity.view')->name('api.platform.capacity.tenant');
    Route::put('/platform/capacity/tenants/{id}', [PlatformCapacityController::class, 'setQuota'])->middleware('platform.can:capacity.manage')->name('api.platform.capacity.set_quota');
    Route::put('/platform/capacity/default', [PlatformCapacityController::class, 'setDefault'])->middleware('platform.can:capacity.manage')->name('api.platform.capacity.default');

    // Platform Pricing Settings (OD-27)
    Route::get('/platform/pricing', [PlatformPricingController::class, 'show'])->middleware('platform.can:plans.view')->name('api.platform.pricing.show');
    Route::put('/platform/pricing', [PlatformPricingController::class, 'update'])->middleware('platform.can:plans.manage')->name('api.platform.pricing.update');
});

// Google OAuth callback (ADR-008). Google sends no tenant header or token: the tenant comes only from the
// single-use state issued by GET /integrations/google/connect.
Route::get('/integrations/google/callback', [GoogleIntegrationController::class, 'callback'])
    ->middleware('throttle:20,1')
    ->name('api.integrations.google.callback');

// Tenant-scoped endpoints (protected by TenantResolutionMiddleware)
Route::middleware(['tenant'])->group(function () {
    Route::get('/tenant/current', TenantCurrentController::class)->name('api.tenant.current');

    // Public academy landing data (opt-in content only)
    // ADR-012 §3: adult learner sign-up for content creators (tenant from host/header).
    Route::post('/public/learners/signup', [LearnerSignupController::class, 'store'])
        ->middleware('throttle:10,1')
        ->middleware('access.gate:public.academy.signup')->name('api.public.learners.signup');

    Route::prefix('public/academy')->group(function () {
        Route::get('/profile', [PublicAcademyController::class, 'profile'])->name('api.public.academy.profile');
        Route::get('/logo', [PublicAcademyController::class, 'logo'])->name('api.public.academy.logo');
        Route::get('/courses', [PublicAcademyController::class, 'courses'])->middleware('access.gate:public.academy.courses')->name('api.public.academy.courses');
        Route::get('/courses/{id}', [PublicAcademyController::class, 'course'])->middleware('access.gate:public.academy.courses.detail')->name('api.public.academy.course');
        Route::get('/courses/{id}/image', [PublicAcademyController::class, 'courseImage'])->name('api.public.academy.course_image');
        Route::get('/teachers', [PublicAcademyController::class, 'teachers'])->middleware('access.gate:public.academy.teachers')->name('api.public.academy.teachers');
        Route::get('/teachers/{id}', [PublicAcademyController::class, 'teacher'])->middleware('access.gate:public.academy.teachers.detail')->name('api.public.academy.teacher');
        Route::get('/teachers/{id}/image', [PublicAcademyController::class, 'teacherImage'])->name('api.public.academy.teacher_image');
    });

    // Tenant Authentication endpoints (throttled to 10/min)
    Route::post('/auth/login', LoginController::class)
        ->middleware('throttle:auth')
        ->name('api.auth.login');

    // ADR-013: the separate parent portal (parent's mobile + a child's mobile or code).
    Route::post('/auth/parent/login', ParentLoginController::class)
        ->middleware('throttle:parent-portal')
        ->name('api.auth.parent.login');

    // Forgot password: a mailed code, then a new password.
    Route::post('/auth/password/forgot', [PasswordResetController::class, 'forgot'])
        ->middleware('throttle:email-code')
        ->name('api.auth.password.forgot');
    Route::post('/auth/password/reset', [PasswordResetController::class, 'reset'])
        ->middleware('throttle:email-code')
        ->name('api.auth.password.reset');

    // Support exchange: POSTing the one-time code (from platform) returns the bearer token.
    // Not behind tenant.auth — the code itself is the credential.
    Route::post('/auth/support/exchange', [SupportExchangeController::class, 'exchange'])
        ->middleware('throttle:auth')
        ->name('api.auth.support.exchange');

    // DAC-3: access.gate refuses a route whose pages are all closed or hidden (config/access_registry.php).
    Route::middleware(['tenant.auth', 'access.gate'])->group(function () {
        Route::get('/auth/me', MeController::class)->name('api.auth.me');

        // ADR-003 (tenant side): invite / list / revoke this organization's own links. Closed until IDENTITY_ENABLED.
        Route::prefix('identity/links')->middleware(['tenant.can:users.update', 'identity.enabled'])->group(function () {
            Route::get('/', [TenantIdentityLinkController::class, 'index'])->name('api.identity.links.index');
            Route::post('/', [TenantIdentityLinkController::class, 'store'])->name('api.identity.links.store');
            Route::delete('/{id}', [TenantIdentityLinkController::class, 'destroy'])->name('api.identity.links.destroy');
        });
        Route::post('/auth/logout', LogoutController::class)->name('api.auth.logout');

        // Scoped "My" Resource Endpoints (R1-A8, R3-4)
        Route::prefix('me')->group(function () {
            Route::get('/children', [MyResourceController::class, 'children'])->name('api.me.children');
            Route::get('/courses', [MyResourceController::class, 'courses'])->name('api.me.courses');
            Route::get('/classes', [MyResourceController::class, 'classes'])->name('api.me.classes');
            Route::get('/students', [MyResourceController::class, 'students'])->name('api.me.students');
            Route::get('/sessions', [MyResourceController::class, 'sessions'])->name('api.me.sessions');
            Route::get('/subscriptions', [MyResourceController::class, 'subscriptions'])->name('api.me.subscriptions');
            Route::get('/entitlements', [MyResourceController::class, 'entitlements'])->name('api.me.entitlements');
            Route::get('/progress', [VideoEventController::class, 'myProgress'])->name('api.me.progress');
            Route::get('/attendance-qr', [MyResourceController::class, 'attendanceQr'])->name('api.me.attendance_qr');
            Route::get('/attendance', [MyResourceController::class, 'attendance'])->name('api.me.attendance');
            // PERF-10: the student's assignments / exams across their active enrollments (one request, not per course)
            Route::get('/assignments', [MyAssessmentController::class, 'assignments'])
                ->middleware(['tenant.module:assessment', 'tenant.can:assignments.view'])
                ->name('api.me.assignments');
            Route::get('/exams', [MyAssessmentController::class, 'exams'])
                ->middleware(['tenant.module:assessment', 'tenant.can:exams.view'])
                ->name('api.me.exams');
            Route::get('/notification-preferences', [NotificationPreferenceController::class, 'show'])->name('api.me.notification_preferences.show');
            Route::put('/notification-preferences', [NotificationPreferenceController::class, 'update'])->name('api.me.notification_preferences.update');
            // OD-37: announcements addressed to me (banner / modal) and receipts
            Route::get('/announcements', [MyAnnouncementController::class, 'index'])->name('api.me.announcements.index');
            Route::post('/announcements/{id}/seen', [MyAnnouncementController::class, 'seen'])->name('api.me.announcements.seen');
            Route::post('/announcements/{id}/dismiss', [MyAnnouncementController::class, 'dismiss'])->name('api.me.announcements.dismiss');
        });

        // OD-37 (ANN-1): academy announcements, notifications.send (scope tenant = anyone, own = own courses)
        Route::prefix('announcements')->group(function () {
            Route::get('/options', [AnnouncementController::class, 'options'])->middleware('tenant.can:announcements.create')->name('api.announcements.options');
            Route::post('/preview', [AnnouncementController::class, 'preview'])->middleware('tenant.can:announcements.create')->name('api.announcements.preview');
            Route::get('/', [AnnouncementController::class, 'index'])->middleware('tenant.can:announcements.view')->name('api.announcements.index');
            Route::post('/', [AnnouncementController::class, 'store'])->middleware('tenant.can:announcements.create')->name('api.announcements.store');
            Route::get('/{id}/recipients', [AnnouncementController::class, 'recipients'])->middleware('tenant.can:announcements.view')->name('api.announcements.recipients');
            Route::post('/{id}/withdraw', [AnnouncementController::class, 'withdraw'])->middleware('tenant.can:announcements.withdraw')->name('api.announcements.withdraw');
        });

        // Centralized Tenant Audit Logs — requires audit.view permission (R0-4)
        Route::get('/audit-logs', [AuditLogController::class, 'index'])
            ->middleware('tenant.can:audit.view')
            ->name('api.audit_logs.index');

        // Notifications
        Route::prefix('notifications')->group(function () {
            Route::get('/', [NotificationController::class, 'index'])->name('api.notifications.index');
            // PERF-06: light payload for the bell's poll (the list loads only when the bell is opened).
            Route::get('/unread-count', [NotificationController::class, 'unreadCount'])->name('api.notifications.unread_count');
            // New sign-ups waiting to be seen: what the wide pop-up shows.
            Route::get('/sign-ups', [NotificationController::class, 'signUps'])->name('api.notifications.sign_ups');
            Route::post('/read-all', [NotificationController::class, 'markAllAsRead'])->name('api.notifications.read_all');
            Route::post('/{id}/read', [NotificationController::class, 'markAsRead'])->name('api.notifications.read');
        });

        // Core - Roles & Permissions Management (R1-A7)
        Route::get('/permissions', [RoleController::class, 'permissions'])
            ->middleware('tenant.can:roles.view')
            ->name('api.permissions.index');

        Route::prefix('roles')->group(function () {
            Route::get('/', [RoleController::class, 'index'])
                ->middleware('tenant.can:roles.view')
                ->name('api.roles.index');
            Route::post('/', [RoleController::class, 'store'])
                ->middleware('tenant.can:roles.create')
                ->name('api.roles.store');
            Route::get('/{id}', [RoleController::class, 'show'])
                ->middleware('tenant.can:roles.view')
                ->name('api.roles.show');
            Route::put('/{id}', [RoleController::class, 'update'])
                ->middleware('tenant.can:roles.update')
                ->name('api.roles.update');
            Route::delete('/{id}', [RoleController::class, 'destroy'])
                ->middleware('tenant.can:roles.delete')
                ->name('api.roles.destroy');
        });

        Route::get('/users/{id}/roles', [RoleController::class, 'getUserRoles'])
            ->middleware('tenant.can:roles.view')
            ->name('api.users.roles.index');
        Route::put('/users/{id}/roles', [RoleController::class, 'updateUserRoles'])
            ->middleware('tenant.can:roles.assign')
            ->name('api.users.roles.update');
        // DAC-6: what is allowed, denied or hidden for one person, on top of their roles.
        Route::get('/users/{id}/access', [UserAccessController::class, 'show'])->middleware('tenant.can:roles.view')->name('api.users.access.show');
        Route::put('/users/{id}/access', [UserAccessController::class, 'update'])->middleware('tenant.can:roles.assign')->name('api.users.access.update');
        Route::get('/users/{id}/effective-permissions', [RoleController::class, 'getUserEffectivePermissions'])
            ->middleware('tenant.can:roles.view')
            ->name('api.users.effective_permissions');

        // ADR-012 §5 (SEG-6): what this tenant pays the platform; proof upload.
        Route::get('/tenant/plan', [TenantPlanController::class, 'show'])
            ->middleware('tenant.can:platform_plan.view')
            ->name('api.tenant.plan.show');
        Route::post('/tenant/plan/invoices/{id}/proof', [TenantPlanController::class, 'submitProof'])
            ->middleware(['tenant.can:platform_plan.pay', 'throttle:10,1'])
            ->whereUuid('id')
            ->name('api.tenant.plan.invoice_proof');

        // ADR-006 (CAP-1): seats (student = code). The academy can read and request; only the platform can grant.
        Route::get('/tenant/capacity', [CapacityController::class, 'show'])
            ->middleware('tenant.can:students.view')
            ->name('api.tenant.capacity.show');
        Route::get('/tenant/capacity-requests', [CapacityController::class, 'index'])
            ->middleware('tenant.can:capacity.request')
            ->name('api.tenant.capacity_requests.index');
        Route::post('/tenant/capacity-requests', [CapacityController::class, 'store'])
            ->middleware(['tenant.can:capacity.request', 'throttle:10,1'])
            ->name('api.tenant.capacity_requests.store');

        // Tenant Settings (R2-7)
        Route::put('/tenant/settings', [TenantCurrentController::class, 'update'])
            ->middleware('tenant.can:settings.identity')
            ->name('api.tenant.settings.update');
        Route::post('/tenant/logo', [TenantCurrentController::class, 'storeLogo'])
            ->middleware('tenant.can:settings.identity')
            ->name('api.tenant.logo.store');
        Route::delete('/tenant/logo', [TenantCurrentController::class, 'destroyLogo'])
            ->middleware('tenant.can:settings.identity')
            ->name('api.tenant.logo.destroy');
        // Tenant Google connection (OD-3, ADR-008)
        Route::prefix('integrations/google')->middleware('tenant.can:integrations.google')->group(function () {
            Route::get('/', [GoogleIntegrationController::class, 'show'])->name('api.integrations.google.show');
            Route::get('/connect', [GoogleIntegrationController::class, 'connect'])->middleware('throttle:10,1')->name('api.integrations.google.connect');
            Route::delete('/', [GoogleIntegrationController::class, 'destroy'])->name('api.integrations.google.destroy');
        });

        // Tenant WAAPI WhatsApp Gateway integration (https://waapi.octopusteam.net/docs)
        Route::prefix('integrations/waapi')->middleware('tenant.can:integrations.whatsapp')->group(function () {
            Route::get('/settings', [WaapiIntegrationController::class, 'settings'])->name('api.integrations.waapi.settings');
            Route::put('/settings', [WaapiIntegrationController::class, 'updateSettings'])->name('api.integrations.waapi.settings.update');
            Route::delete('/settings', [WaapiIntegrationController::class, 'destroySettings'])->name('api.integrations.waapi.settings.destroy');

            Route::get('/devices', [WaapiIntegrationController::class, 'devices'])->name('api.integrations.waapi.devices.index');
            Route::post('/devices', [WaapiIntegrationController::class, 'createDevice'])->name('api.integrations.waapi.devices.create');
            Route::delete('/devices/{uuid}', [WaapiIntegrationController::class, 'deleteDevice'])->name('api.integrations.waapi.devices.destroy');
            Route::get('/devices/{uuid}/qr', [WaapiIntegrationController::class, 'deviceQr'])->name('api.integrations.waapi.devices.qr');
            Route::get('/devices/{uuid}/status', [WaapiIntegrationController::class, 'deviceStatus'])->name('api.integrations.waapi.devices.status');

            Route::get('/apps', [WaapiIntegrationController::class, 'apps'])->name('api.integrations.waapi.apps.index');
            Route::post('/apps', [WaapiIntegrationController::class, 'createApp'])->name('api.integrations.waapi.apps.create');
            Route::delete('/apps/{uuid}', [WaapiIntegrationController::class, 'deleteApp'])->name('api.integrations.waapi.apps.destroy');

            Route::get('/groups', [WaapiIntegrationController::class, 'groups'])->name('api.integrations.waapi.groups.index');
            Route::post('/messages/send', [WaapiIntegrationController::class, 'sendMessage'])->middleware('throttle:30,1')->name('api.integrations.waapi.messages.send');
            Route::post('/messages/status', [WaapiIntegrationController::class, 'messageStatus'])->name('api.integrations.waapi.messages.status');
            Route::get('/logs', [WaapiIntegrationController::class, 'logs'])->name('api.integrations.waapi.logs');

            Route::get('/webhook-settings', [WaapiIntegrationController::class, 'webhookSettings'])->name('api.integrations.waapi.webhook.show');
            Route::post('/webhook-settings', [WaapiIntegrationController::class, 'updateWebhookSettings'])->name('api.integrations.waapi.webhook.update');
            Route::get('/contact-presence', [WaapiIntegrationController::class, 'contactPresence'])->name('api.integrations.waapi.contact_presence');
        });
        // ADR-012 §4: device limit for a content creator's learners.
        Route::get('/tenant/learner-access', [LearnerDeviceController::class, 'showSettings'])
            ->middleware('tenant.can:settings.academic')
            ->name('api.tenant.learner_access.show');
        Route::put('/tenant/learner-access', [LearnerDeviceController::class, 'updateSettings'])
            ->middleware('tenant.can:settings.academic')
            ->name('api.tenant.learner_access.update');
        Route::get('/tenant/notification-settings', [TenantNotificationSettingsController::class, 'show'])
            ->middleware('tenant.can:settings.academic')
            ->name('api.tenant.notification_settings.show');
        Route::put('/tenant/notification-settings', [TenantNotificationSettingsController::class, 'update'])
            ->middleware('tenant.can:settings.academic')
            ->name('api.tenant.notification_settings.update');
        Route::get('/tenant/academic-settings', [AcademicSettingsController::class, 'show'])
            ->middleware('tenant.can:settings.academic')
            ->name('api.tenant.academic_settings.show');
        Route::put('/tenant/academic-settings', [AcademicSettingsController::class, 'update'])
            ->middleware('tenant.can:settings.academic')
            ->name('api.tenant.academic_settings.update');

        // Landing page customisation (ADR-007, TL-1)
        Route::prefix('tenant/landing')->middleware('tenant.can:tenant.branding')->group(function () {
            Route::get('/', [TenantLandingController::class, 'show'])
                ->name('api.tenant.landing.show');
            Route::put('/listing', [TenantLandingController::class, 'setListed'])
                ->middleware('throttle:20,1')
                ->name('api.tenant.landing.listing');
            Route::put('/draft', [TenantLandingController::class, 'saveDraft'])
                ->name('api.tenant.landing.draft.save');
            Route::post('/publish', [TenantLandingController::class, 'publish'])
                ->name('api.tenant.landing.publish');
            Route::delete('/draft', [TenantLandingController::class, 'discardDraft'])
                ->name('api.tenant.landing.draft.discard');
            Route::post('/preview-token', [TenantLandingController::class, 'issuePreviewToken'])
                ->middleware('throttle:10,1')
                ->name('api.tenant.landing.preview_token');
        });

        // Core - Users (R2-1)
        Route::get('/users', [UserController::class, 'index'])->name('api.users.index');
        Route::get('/users/{id}', [UserController::class, 'show'])->name('api.users.show');
        Route::post('/users/{id}/reset-password', [UserController::class, 'resetPassword'])->name('api.users.reset_password');

        // Staff dashboard summary (PERF-07): every section checks its own module + permission + scope.
        Route::get('/dashboard/summary', DashboardSummaryController::class)->name('api.dashboard.summary');

        // Core - Students (R2-1, R2-2)
        Route::get('/students', [StudentController::class, 'index'])->name('api.students.index');
        Route::post('/students', [StudentController::class, 'store'])->name('api.students.store');
        Route::get('/students/{id}', [StudentController::class, 'show'])->name('api.students.show');
        Route::get('/students/{id}/devices', [LearnerDeviceController::class, 'index'])
            ->middleware('tenant.can:students.view')->name('api.students.devices.index');
        Route::delete('/students/{id}/devices', [LearnerDeviceController::class, 'reset'])
            ->middleware('tenant.can:students.update')->name('api.students.devices.reset');
        Route::put('/students/{id}', [StudentController::class, 'update'])->name('api.students.update');
        Route::post('/students/{id}/suspend', [StudentController::class, 'suspend'])->name('api.students.suspend');
        Route::post('/students/{id}/activate', [StudentController::class, 'activate'])->name('api.students.activate');
        Route::post('/students/whatsapp/bulk', [StudentWhatsAppController::class, 'sendBulk'])
            ->middleware(['tenant.can:students.view', 'throttle:15,1'])->name('api.students.whatsapp.bulk');
        Route::post('/students/{studentId}/whatsapp', [StudentWhatsAppController::class, 'send'])
            ->middleware(['tenant.can:students.view', 'throttle:30,1'])->name('api.students.whatsapp.send');
        Route::post('/students/import', [StudentImportController::class, 'store'])->name('api.students.import');

        // OD-62: the teacher picks which assistants may decide on registration requests.
        Route::get('/me/registration-reviewers', [RegistrationReviewerController::class, 'index'])->name('api.registrations.reviewers.index');
        Route::post('/me/registration-reviewers', [RegistrationReviewerController::class, 'store'])->name('api.registrations.reviewers.store');
        Route::delete('/me/registration-reviewers/{staffId}', [RegistrationReviewerController::class, 'destroy'])
            ->whereUuid('staffId')->name('api.registrations.reviewers.destroy');
        // ORG-5: teachers with their subjects, sections and students
        Route::get('/teachers', [TeacherController::class, 'index'])->middleware('tenant.can:teachers.view')->name('api.teachers.index');

        // Student self-registration inbox (registrations.review)
        Route::get('/registration-requests', [RegistrationRequestController::class, 'index'])->name('api.registration_requests.index');
        Route::get('/registration-requests/pending-count', [RegistrationRequestController::class, 'pendingCount'])->name('api.registration_requests.pending_count');
        Route::post('/registration-requests/{id}/approve', [RegistrationRequestController::class, 'approve'])->name('api.registration_requests.approve');
        Route::post('/registration-requests/{id}/reject', [RegistrationRequestController::class, 'reject'])->name('api.registration_requests.reject');
        Route::get('/imports', [StudentImportController::class, 'index'])->name('api.imports.index');
        Route::get('/imports/{id}', [StudentImportController::class, 'show'])->name('api.imports.show');
        Route::get('/student/academies', StudentUnifiedOverviewController::class)->name('api.student.academies');

        // Grades are not an online-assessment thing only: paper quizzes (offline module) write the same
        // `grades` rows, so an offline-only academy's students and parents read them here too (G-1).
        Route::get('/students/{studentId}/grades', [GradeController::class, 'studentGrades'])->name('api.students.grades');

        // Core - Staff (R2-1)
        Route::get('/staff', [StaffController::class, 'index'])->name('api.staff.index');
        Route::post('/staff', [StaffController::class, 'store'])->name('api.staff.store');
        Route::get('/staff/{id}', [StaffController::class, 'show'])->name('api.staff.show');
        Route::post('/staff/{id}/assignments', [StaffController::class, 'assign'])->name('api.staff.assignments');
        Route::get('/staff/{id}/public-profile', [ProfileImageController::class, 'showStaffProfile'])->name('api.staff.public_profile.show');
        Route::put('/staff/{id}/public-profile', [ProfileImageController::class, 'updateStaffProfile'])->name('api.staff.public_profile.update');
        Route::post('/staff/{id}/photo', [ProfileImageController::class, 'storeStaffPhoto'])->name('api.staff.photo.store');
        Route::delete('/staff/{id}/photo', [ProfileImageController::class, 'destroyStaffPhoto'])->name('api.staff.photo.destroy');
        Route::get('/staff/{id}/photo', [ProfileImageController::class, 'showStaffPhoto'])->name('api.staff.photo.show');

        // OD-52: the assistant's follow-up page (marks, parents to call, money due); staff only, scoped by grades.view
        Route::prefix('follow-up')->middleware('tenant.can:grades.view')->group(function () {
            Route::get('/summary', [StudentFollowUpController::class, 'summary'])->name('api.follow_up.summary');
            Route::get('/grades', [StudentFollowUpController::class, 'grades'])->name('api.follow_up.grades');
            Route::get('/needs-contact', [StudentFollowUpController::class, 'needsContact'])->name('api.follow_up.needs_contact');
            Route::get('/dues', [StudentFollowUpController::class, 'dues'])->name('api.follow_up.dues');
        });

        // Core - Parents (R2-1)
        Route::get('/parents', [ParentController::class, 'index'])->name('api.parents.index');
        Route::post('/parents', [ParentController::class, 'store'])->name('api.parents.store');
        Route::get('/parents/{id}', [ParentController::class, 'show'])->name('api.parents.show');
        Route::post('/parents/{id}/children', [ParentController::class, 'linkChild'])->name('api.parents.children.link');
        Route::delete('/parents/{id}/children/{studentId}', [ParentController::class, 'unlinkChild'])->name('api.parents.children.unlink');
        Route::post('/parents/{id}/whatsapp-opt-in', [ParentController::class, 'setWhatsAppOptIn'])->name('api.parents.whatsapp.optin');

        // Online Learning Module (courses, lessons, enrollments, meetings, media)
        Route::middleware(['tenant.module:online'])->group(function () {
            // Courses (R4-2)
            Route::get('/courses', [CourseController::class, 'index'])->name('api.courses.index');
            Route::post('/courses', [CourseController::class, 'store'])
                ->middleware('tenant.can:courses.create')
                ->name('api.courses.create');
            Route::get('/courses/{id}', [CourseController::class, 'show'])->name('api.courses.show');
            Route::get('/courses/{id}/outline', [CourseController::class, 'outline'])->name('api.courses.outline');
            Route::put('/courses/{id}', [CourseController::class, 'update'])
                ->middleware('tenant.can:courses.update')
                ->name('api.courses.update');
            Route::post('/courses/{id}/cover', [ProfileImageController::class, 'storeCourseCover'])->name('api.courses.cover.store');
            Route::delete('/courses/{id}/cover', [ProfileImageController::class, 'destroyCourseCover'])->name('api.courses.cover.destroy');
            Route::get('/courses/{id}/cover', [ProfileImageController::class, 'showCourseCover'])->name('api.courses.cover.show');
            Route::post('/courses/{id}/publish', [CourseController::class, 'publish'])
                ->middleware('tenant.can:courses.publish')
                ->name('api.courses.publish');
            Route::post('/courses/{id}/unpublish', [CourseController::class, 'unpublish'])
                ->middleware('tenant.can:courses.publish')
                ->name('api.courses.unpublish');
            Route::delete('/courses/{id}', [CourseController::class, 'destroy'])
                ->middleware('tenant.can:courses.delete')
                ->name('api.courses.destroy');
            Route::get('/courses/{id}/progress', [VideoEventController::class, 'courseProgress'])
                ->middleware(['tenant.can:courses.view', 'staff.only:courses.view'])
                ->name('api.courses.progress');

            // AUD-9: the course's teacher assigns their assistants (scope checked in the controller)
            Route::get('/courses/{id}/assistants', [AssistantAssignmentController::class, 'indexForCourse'])
                ->middleware('tenant.can:courses.update')
                ->name('api.courses.assistants.index');
            Route::post('/courses/{id}/assistants', [AssistantAssignmentController::class, 'storeForCourse'])
                ->middleware('tenant.can:courses.update')
                ->name('api.courses.assistants.store');
            Route::delete('/courses/{id}/assistants/{staffId}', [AssistantAssignmentController::class, 'destroyForCourse'])
                ->middleware('tenant.can:courses.update')
                ->whereUuid('staffId')
                ->name('api.courses.assistants.destroy');

            // Course Modules (R4-2)
            Route::get('/courses/{id}/modules', [CourseModuleController::class, 'index'])
                ->middleware(['tenant.can:courses.view', 'staff.only:courses.view'])
                ->name('api.modules.index');
            Route::post('/courses/{id}/modules', [CourseModuleController::class, 'store'])
                ->middleware('tenant.can:courses.update')
                ->name('api.modules.create');
            Route::put('/modules/{id}', [CourseModuleController::class, 'update'])
                ->middleware('tenant.can:courses.update')
                ->name('api.modules.update');
            Route::delete('/modules/{id}', [CourseModuleController::class, 'destroy'])
                ->middleware('tenant.can:courses.delete')
                ->name('api.modules.destroy');
            Route::post('/courses/{id}/modules/reorder', [CourseModuleController::class, 'reorder'])
                ->middleware('tenant.can:lessons.reorder')
                ->name('api.modules.reorder');

            // Lessons (R4-2, R4-4)
            Route::get('/courses/{courseId}/lessons', [LessonController::class, 'index'])->name('api.lessons.index');
            Route::post('/courses/{courseId}/lessons', [LessonController::class, 'store'])
                ->middleware('tenant.can:lessons.create')
                ->name('api.lessons.create');
            Route::get('/courses/{courseId}/lessons/{id}', [LessonController::class, 'show'])->name('api.lessons.show');
            Route::put('/lessons/{id}', [LessonController::class, 'update'])
                ->middleware('tenant.can:lessons.update')
                ->name('api.lessons.update');
            Route::delete('/lessons/{id}', [LessonController::class, 'destroy'])
                ->middleware('tenant.can:lessons.delete')
                ->name('api.lessons.destroy');
            Route::post('/lessons/{id}/publish', [LessonController::class, 'publish'])
                ->middleware('tenant.can:lessons.update')
                ->name('api.lessons.publish');
            Route::post('/lessons/{id}/unpublish', [LessonController::class, 'unpublish'])
                ->middleware('tenant.can:lessons.update')
                ->name('api.lessons.unpublish');
            Route::post('/modules/{id}/lessons/reorder', [LessonController::class, 'reorder'])
                ->middleware('tenant.can:lessons.reorder')
                ->name('api.lessons.reorder');
            Route::post('/lessons/{id}/complete', [LessonController::class, 'complete'])->name('api.lessons.complete');
            // ORG-5: questions at chosen moments of a lesson
            Route::get('/lessons/{lessonId}/questions', [LessonQuestionController::class, 'index'])->name('api.lesson_questions.index');
            Route::post('/lessons/{lessonId}/questions', [LessonQuestionController::class, 'store'])
                ->middleware('tenant.can:lessons.update')->name('api.lesson_questions.store');
            Route::get('/lessons/{lessonId}/question-results', [LessonQuestionController::class, 'results'])
                ->middleware('tenant.can:lessons.update')->name('api.lesson_questions.results');
            Route::put('/lesson-questions/{id}', [LessonQuestionController::class, 'update'])
                ->middleware('tenant.can:lessons.update')->name('api.lesson_questions.update');
            Route::delete('/lesson-questions/{id}', [LessonQuestionController::class, 'destroy'])
                ->middleware('tenant.can:lessons.update')->name('api.lesson_questions.destroy');
            Route::post('/lesson-questions/{id}/answer', [LessonQuestionController::class, 'answer'])->name('api.lesson_questions.answer');
            Route::post('/lessons/{id}/events', [VideoEventController::class, 'store'])->name('api.lessons.events');

            // Materials (R4-2)
            Route::post('/lessons/{id}/materials', [LessonMaterialController::class, 'store'])
                ->middleware('tenant.can:materials.create')
                ->name('api.materials.create');
            Route::get('/materials/{id}/download', [LessonMaterialController::class, 'download'])
                ->name('api.materials.download');
            Route::delete('/materials/{id}', [LessonMaterialController::class, 'destroy'])
                ->middleware('tenant.can:materials.delete')
                ->name('api.materials.destroy');

            // Enrollments
            Route::post('/courses/{courseId}/enroll', [EnrollmentController::class, 'enroll'])->name('api.enrollments.enroll');
            Route::get('/courses/{courseId}/enrollments', [EnrollmentController::class, 'index'])
                ->middleware('tenant.can:enrollments.view')
                ->name('api.enrollments.index');
            Route::put('/enrollments/{id}/mode', [StudyModeController::class, 'update'])
                ->middleware(['tenant.can:enrollments.create', 'staff.only:enrollments.create'])
                ->name('api.enrollments.mode');
            Route::get('/students/{studentId}/enrollments', [EnrollmentController::class, 'studentEnrollments'])->name('api.students.enrollments');

            // Integrations & Media (Meetings & Videos)
            Route::get('/meetings', [MeetingController::class, 'index'])->middleware('tenant.can:meetings.view')->name('api.meetings.index');
            Route::post('/meetings', [MeetingController::class, 'store'])->middleware('tenant.can:meetings.create')->name('api.meetings.create');
            Route::get('/meetings/{id}', [MeetingController::class, 'show'])->middleware('tenant.can:meetings.view')->name('api.meetings.show');
            Route::get('/meetings/{id}/join', [MeetingController::class, 'joinUrl'])->middleware('tenant.can:meetings.view')->name('api.meetings.join');
            Route::get('/meetings/{id}/attendance', [MeetingController::class, 'attendance'])->middleware('tenant.can:meetings.view')->name('api.meetings.attendance');
            Route::post('/meetings/{id}/cancel', [MeetingController::class, 'cancel'])->middleware('tenant.can:meetings.manage')->name('api.meetings.cancel');

            Route::post('/meetings/{id}/end', [MeetingController::class, 'end'])->middleware('tenant.can:meetings.manage')->name('api.meetings.end');

            // ADR-008: direct uploads to the tenant's Google Drive folder
            Route::post('/media/uploads', [MediaUploadController::class, 'store'])->middleware(['tenant.can:media.upload', 'throttle:30,1'])->name('api.media.uploads.store');
            Route::get('/media/uploads/{id}', [MediaUploadController::class, 'show'])->middleware(['tenant.can:media.upload', 'throttle:120,1'])->name('api.media.uploads.show');
            Route::post('/media/uploads/{id}/complete', [MediaUploadController::class, 'complete'])->middleware('tenant.can:media.upload')->name('api.media.uploads.complete');
            Route::get('/media', [MediaController::class, 'index'])->middleware(['tenant.can:media.view', 'staff.only:media.view'])->name('api.media.index');
            Route::post('/media', [MediaController::class, 'store'])->middleware('tenant.can:media.upload')->name('api.media.upload');
            Route::get('/media/{id}', [MediaController::class, 'show'])->middleware(['tenant.can:media.view', 'staff.only:media.view'])->name('api.media.show');
            Route::get('/media/{id}/embed', [MediaController::class, 'embedUrl'])->middleware('tenant.can:media.view')->name('api.media.embed');
        });

        // Offline Learning Module (classes, sessions, attendance, branches, classrooms)
        Route::middleware(['tenant.module:offline'])->group(function () {
            // Branches (R2-3)
            Route::prefix('branches')->group(function () {
                Route::get('/', [BranchController::class, 'index'])->name('api.branches.index');
                Route::post('/', [BranchController::class, 'store'])->name('api.branches.store');
                Route::get('/{id}', [BranchController::class, 'show'])->name('api.branches.show');
                Route::put('/{id}', [BranchController::class, 'update'])->name('api.branches.update');
                Route::delete('/{id}', [BranchController::class, 'destroy'])->name('api.branches.destroy');
                Route::get('/{id}/classrooms', [BranchController::class, 'classrooms'])->name('api.branches.classrooms.index');
                Route::post('/{id}/classrooms', [BranchController::class, 'storeClassroom'])->name('api.branches.classrooms.store');
            });

            // Classrooms (R2-3)
            Route::prefix('classrooms')->group(function () {
                Route::get('/', [ClassroomController::class, 'index'])->name('api.classrooms.index');
                Route::get('/{id}', [ClassroomController::class, 'show'])->name('api.classrooms.show');
                Route::put('/{id}', [ClassroomController::class, 'update'])->name('api.classrooms.update');
                Route::delete('/{id}', [ClassroomController::class, 'destroy'])->name('api.classrooms.destroy');
            });

            // Classes
            Route::get('/classes', [ClassController::class, 'index'])->name('api.classes.index');
            Route::post('/classes', [ClassController::class, 'store'])
                ->middleware('tenant.can:classes.create')
                ->name('api.classes.create');
            Route::get('/classes/{id}', [ClassController::class, 'show'])->name('api.classes.show');
            Route::put('/classes/{id}', [ClassController::class, 'update'])
                ->middleware('tenant.can:classes.update')
                ->name('api.classes.update');
            Route::delete('/classes/{id}', [ClassController::class, 'destroy'])
                ->middleware('tenant.can:classes.delete')
                ->name('api.classes.destroy');
            Route::post('/classes/{id}/students', [ClassController::class, 'enrollStudent'])
                ->middleware('tenant.can:classes.manage_students')
                ->name('api.classes.students.enroll');
            Route::put('/classes/{id}/students/{studentId}', [ClassController::class, 'updateStudent'])
                ->middleware('tenant.can:classes.manage_students')
                ->name('api.classes.students.update');
            Route::delete('/classes/{id}/students/{studentId}', [ClassController::class, 'removeStudent'])
                ->middleware('tenant.can:classes.manage_students')
                ->name('api.classes.students.remove');

            // AUD-9: the class's teacher assigns their assistants (scope checked in the controller)
            Route::get('/classes/{id}/assistants', [AssistantAssignmentController::class, 'indexForClass'])
                ->middleware('tenant.can:classes.update')
                ->name('api.classes.assistants.index');
            Route::post('/classes/{id}/assistants', [AssistantAssignmentController::class, 'storeForClass'])
                ->middleware('tenant.can:classes.update')
                ->name('api.classes.assistants.store');
            Route::delete('/classes/{id}/assistants/{staffId}', [AssistantAssignmentController::class, 'destroyForClass'])
                ->middleware('tenant.can:classes.update')
                ->whereUuid('staffId')
                ->name('api.classes.assistants.destroy');

            // Sessions
            Route::get('/sessions', [SessionController::class, 'indexAll'])->name('api.sessions.index_all');
            Route::get('/sessions/{id}', [SessionController::class, 'showById'])->name('api.sessions.show_by_id');
            Route::post('/sessions/{id}/start', [SessionController::class, 'start'])
                ->middleware('tenant.can:sessions.update')
                ->name('api.sessions.start');
            Route::post('/sessions/{id}/end', [SessionController::class, 'end'])
                ->middleware('tenant.can:sessions.update')
                ->name('api.sessions.end');
            Route::post('/sessions/{id}/cancel', [SessionController::class, 'cancel'])
                ->middleware('tenant.can:sessions.update')
                ->name('api.sessions.cancel');
            Route::post('/sessions/{id}/reopen', [SessionController::class, 'reopen'])
                ->middleware('tenant.can:sessions.reopen')
                ->name('api.sessions.reopen');
            Route::put('/sessions/{id}/schedule', [SessionController::class, 'reschedule'])
                ->middleware('tenant.can:sessions.update')
                ->name('api.sessions.reschedule');
            Route::get('/offline/today', OfflineTodayController::class)
                ->middleware('tenant.can:sessions.view,attendance.record,attendance.scan')
                ->name('api.offline.today');
            Route::get('/classes/{classId}/sessions', [SessionController::class, 'index'])->name('api.sessions.index');
            Route::post('/classes/{classId}/sessions', [SessionController::class, 'store'])
                ->middleware('tenant.can:sessions.create')
                ->name('api.sessions.create');
            Route::get('/classes/{classId}/sessions/{id}', [SessionController::class, 'show'])->name('api.sessions.show');

            // SEG-10 (P5 / OD-30): recurring weekly schedules & conflict overview
            Route::get('/schedules', [ClassScheduleController::class, 'index'])
                ->middleware('tenant.can:sessions.view')
                ->name('api.schedules.index');
            Route::get('/schedule/weekly', [ClassScheduleController::class, 'weekly'])
                ->middleware('tenant.can:sessions.view')
                ->name('api.schedule.weekly');
            Route::get('/classes/{classId}/schedules', [ClassScheduleController::class, 'forClass'])
                ->middleware('tenant.can:sessions.view')
                ->name('api.classes.schedules.index');
            Route::post('/classes/{classId}/schedules', [ClassScheduleController::class, 'store'])
                ->middleware('tenant.can:schedules.create')
                ->name('api.classes.schedules.store');
            Route::put('/schedules/{id}', [ClassScheduleController::class, 'update'])
                ->whereUuid('id')
                ->middleware('tenant.can:schedules.update')
                ->name('api.schedules.update');
            Route::delete('/schedules/{id}', [ClassScheduleController::class, 'destroy'])
                ->whereUuid('id')
                ->middleware('tenant.can:schedules.delete')
                ->name('api.schedules.destroy');
            Route::post('/schedules/{id}/generate', [ClassScheduleController::class, 'generate'])
                ->whereUuid('id')
                ->middleware('tenant.can:schedules.update')
                ->name('api.schedules.generate');

            // Attendance - Records, Corrections & Reporting
            Route::post('/sessions/{sessionId}/attendance', [AttendanceController::class, 'record'])
                ->middleware('tenant.can:attendance.record')
                ->name('api.attendance.record');
            Route::post('/sessions/{sessionId}/attendance/bulk', [AttendanceController::class, 'bulk'])
                ->middleware('tenant.can:attendance.record')
                ->name('api.attendance.bulk');
            Route::post('/sessions/{sessionId}/attendance/scan', [AttendanceController::class, 'qrScan'])
                ->middleware('tenant.can:attendance.scan,attendance.record')
                ->name('api.attendance.scan');
            Route::put('/attendance-records/{id}', [AttendanceController::class, 'correct'])
                ->middleware('tenant.can:attendance.correct')
                ->name('api.attendance.correct');
            Route::delete('/attendance-records/{id}', [AttendanceController::class, 'destroy'])
                ->middleware('tenant.can:attendance.delete')
                ->name('api.attendance.destroy');
            Route::get('/sessions/{sessionId}/attendance/report', [AttendanceController::class, 'report'])
                ->middleware('tenant.can:attendance.view,attendance.record,attendance.scan,sessions.view')
                ->name('api.attendance.report');

            // Offline Homework Checks (OD-32)
            Route::get('/sessions/{sessionId}/homework-checks', [OfflineHomeworkCheckController::class, 'index'])
                ->middleware(['tenant.can:sessions.view', 'staff.only:sessions.view'])
                ->name('api.homework_checks.index');
            Route::post('/sessions/{sessionId}/homework-checks', [OfflineHomeworkCheckController::class, 'store'])
                ->middleware('tenant.can:homework_checks.record')
                ->name('api.homework_checks.store');
            Route::post('/sessions/{sessionId}/homework-checks/bulk', [OfflineHomeworkCheckController::class, 'bulk'])
                ->middleware('tenant.can:homework_checks.record')
                ->name('api.homework_checks.bulk');

            // Offline Assessments & Paper Scores (OD-32)
            Route::get('/classes/{classId}/offline-assessments', [OfflineAssessmentController::class, 'index'])
                ->middleware(['tenant.can:classes.view', 'staff.only:classes.view'])
                ->name('api.offline_assessments.index');
            Route::post('/classes/{classId}/offline-assessments', [OfflineAssessmentController::class, 'store'])
                ->middleware('tenant.can:offline_assessments.manage')
                ->name('api.offline_assessments.store');
            Route::get('/offline-assessments/{id}', [OfflineAssessmentController::class, 'show'])
                ->middleware(['tenant.can:classes.view', 'staff.only:classes.view'])
                ->name('api.offline_assessments.show');
            Route::post('/offline-assessments/{id}/scores', [OfflineAssessmentController::class, 'recordScores'])
                ->middleware('tenant.can:offline_scores.record')
                ->name('api.offline_assessments.scores');
        });

        // Assessment Module (assignments, exams, grades, question banks, grading inbox)
        Route::middleware(['tenant.module:assessment', 'course.scope'])->group(function () {
            // Assignments (R6-4)
            Route::get('/courses/{courseId}/assignments', [AssignmentController::class, 'index'])->name('api.assignments.index');
            Route::post('/courses/{courseId}/assignments', [AssignmentController::class, 'store'])
                ->middleware('tenant.can:assignments.create')
                ->name('api.assignments.create');
            Route::get('/courses/{courseId}/assignments/{id}', [AssignmentController::class, 'show'])->name('api.assignments.show');
            Route::put('/courses/{courseId}/assignments/{id}', [AssignmentController::class, 'update'])
                ->middleware('tenant.can:assignments.update')
                ->name('api.assignments.update');
            Route::delete('/courses/{courseId}/assignments/{id}', [AssignmentController::class, 'destroy'])
                ->middleware('tenant.can:assignments.delete')
                ->name('api.assignments.destroy');
            Route::get('/courses/{courseId}/assignments/{id}/submissions', [AssignmentController::class, 'submissions'])
                ->middleware('tenant.can:assignments.grade')
                ->name('api.assignments.submissions');
            Route::post('/courses/{courseId}/assignments/{id}/submit', [AssignmentController::class, 'submit'])->name('api.assignments.submit');
            Route::get('/courses/{courseId}/assignments/{id}/submissions/{submissionId}/file', [AssignmentController::class, 'downloadFile'])->name('api.assignments.download_file');
            Route::post('/courses/{courseId}/assignments/{id}/submissions/{submissionId}/grade', [AssignmentController::class, 'grade'])
                ->middleware('tenant.can:assignments.grade')
                ->name('api.assignments.grade');
            // Assignment questions (same shape as exam questions, optional image) and their grading
            Route::get('/courses/{courseId}/assignments/{id}/questions', [AssignmentQuestionController::class, 'index'])->name('api.assignments.questions.index');
            Route::post('/courses/{courseId}/assignments/{id}/questions', [AssignmentQuestionController::class, 'store'])
                ->middleware('tenant.can:assignments.update')
                ->name('api.assignments.questions.add');
            Route::put('/courses/{courseId}/assignments/{id}/questions/{questionId}', [AssignmentQuestionController::class, 'update'])
                ->middleware('tenant.can:assignments.update')
                ->name('api.assignments.questions.update');
            Route::delete('/courses/{courseId}/assignments/{id}/questions/{questionId}', [AssignmentQuestionController::class, 'destroy'])
                ->middleware('tenant.can:assignments.update')
                ->name('api.assignments.questions.delete');
            Route::get('/courses/{courseId}/assignments/{id}/submissions/{submissionId}/answers', [AssignmentQuestionController::class, 'submissionAnswers'])
                ->middleware('tenant.can:assignments.grade')
                ->name('api.assignments.submission_answers');
            Route::post('/courses/{courseId}/assignments/{id}/submissions/{submissionId}/answers/{answerId}/grade', [AssignmentQuestionController::class, 'gradeAnswer'])
                ->middleware('tenant.can:assignments.grade')
                ->name('api.assignments.grade_answer');

            // Question / model-answer images and model-answer release (exams and assignments)
            Route::post('/courses/{courseId}/{kind}/{id}/questions/{questionId}/image', [QuestionMediaController::class, 'store'])
                ->where('kind', 'exams|assignments')->name('api.questions.image.store');
            Route::delete('/courses/{courseId}/{kind}/{id}/questions/{questionId}/image', [QuestionMediaController::class, 'destroy'])
                ->where('kind', 'exams|assignments')->name('api.questions.image.destroy');
            Route::get('/courses/{courseId}/{kind}/{id}/questions/{questionId}/image', [QuestionMediaController::class, 'show'])
                ->where('kind', 'exams|assignments')->name('api.questions.image.show');
            Route::get('/courses/{courseId}/{kind}/{id}/model-answers', [ModelAnswerController::class, 'show'])
                ->where('kind', 'exams|assignments')->name('api.model_answers.show');
            Route::get('/courses/{courseId}/{kind}/{id}/model-answers/status', [ModelAnswerController::class, 'status'])
                ->where('kind', 'exams|assignments')->name('api.model_answers.status');
            Route::post('/courses/{courseId}/{kind}/{id}/model-answers/release', [ModelAnswerController::class, 'release'])
                ->where('kind', 'exams|assignments')->name('api.model_answers.release');
            Route::post('/courses/{courseId}/{kind}/{id}/model-answers/revoke', [ModelAnswerController::class, 'revoke'])
                ->where('kind', 'exams|assignments')->name('api.model_answers.revoke');
            Route::post('/courses/{courseId}/{kind}/{id}/model-answers/auto-release', [ModelAnswerController::class, 'setAutoRelease'])
                ->where('kind', 'exams|assignments')->name('api.model_answers.auto_release');

            Route::post('/courses/{courseId}/assignments/{id}/publish-grades', [AssignmentController::class, 'publishGrades'])
                ->middleware('tenant.can:assignments.publish')
                ->name('api.assignments.publish_grades');

            // Exams (R6-1, R6-2, R6-3)
            Route::get('/courses/{courseId}/exams', [ExamController::class, 'index'])->name('api.exams.index');
            Route::post('/courses/{courseId}/exams', [ExamController::class, 'store'])
                ->middleware('tenant.can:exams.create')
                ->name('api.exams.create');
            Route::get('/courses/{courseId}/exams/{id}', [ExamController::class, 'show'])->name('api.exams.show');
            Route::put('/courses/{courseId}/exams/{id}', [ExamController::class, 'update'])
                ->middleware('tenant.can:exams.update')
                ->name('api.exams.update');
            Route::delete('/courses/{courseId}/exams/{id}', [ExamController::class, 'destroy'])
                ->middleware('tenant.can:exams.delete')
                ->name('api.exams.destroy');
            Route::post('/courses/{courseId}/exams/{id}/publish', [ExamController::class, 'publish'])
                ->middleware('tenant.can:exams.publish')
                ->name('api.exams.publish');
            Route::post('/courses/{courseId}/exams/{id}/close', [ExamController::class, 'close'])
                ->middleware('tenant.can:exams.publish')
                ->name('api.exams.close');
            Route::post('/courses/{courseId}/exams/{id}/archive', [ExamController::class, 'archive'])
                ->middleware('tenant.can:exams.publish')
                ->name('api.exams.archive');

            // Exam Questions (R6-3)
            Route::get('/courses/{courseId}/exams/{id}/questions', [ExamController::class, 'questions'])->name('api.exams.questions.index');
            Route::post('/courses/{courseId}/exams/{id}/questions', [ExamController::class, 'addQuestion'])
                ->middleware('tenant.can:exams.update')
                ->name('api.exams.questions.add');
            Route::put('/courses/{courseId}/exams/{id}/questions/{questionId}', [ExamController::class, 'updateQuestion'])
                ->middleware('tenant.can:exams.update')
                ->name('api.exams.questions.update');
            Route::delete('/courses/{courseId}/exams/{id}/questions/{questionId}', [ExamController::class, 'deleteQuestion'])
                ->middleware('tenant.can:exams.update')
                ->name('api.exams.questions.delete');
            Route::post('/courses/{courseId}/exams/{id}/questions/reorder', [ExamController::class, 'reorderQuestions'])
                ->middleware('tenant.can:exams.update')
                ->name('api.exams.questions.reorder');
            Route::post('/courses/{courseId}/exams/{id}/questions/import-from-bank', [QuestionBankController::class, 'importToExam'])
                ->middleware('tenant.can:exams.update')
                ->name('api.exams.questions.import');

            // Exam Runner & Attempts (R6-2)
            Route::post('/courses/{courseId}/exams/{id}/start', [ExamController::class, 'start'])->name('api.exams.start');
            Route::get('/courses/{courseId}/exams/{id}/active-attempt', [ExamController::class, 'activeAttempt'])->name('api.exams.active_attempt');
            Route::post('/courses/{courseId}/exams/{id}/attempts/{attemptId}/integrity-events', [ExamController::class, 'recordIntegrityEvent'])
                ->middleware('throttle:60,1')
                ->name('api.exams.integrity_events');
            Route::post('/courses/{courseId}/exams/{id}/attempts/{attemptId}/heartbeat', [ExamController::class, 'heartbeat'])->name('api.exams.heartbeat');
            Route::get('/courses/{courseId}/exams/{id}/attempts/{attemptId}', [ExamController::class, 'getAttempt'])->name('api.exams.attempts.show');
            Route::post('/courses/{courseId}/exams/{id}/attempts/{attemptId}/answers', [ExamController::class, 'submitAnswer'])->name('api.exams.answers.submit');
            Route::post('/courses/{courseId}/exams/{id}/attempts/{attemptId}/submit', [ExamController::class, 'submit'])->name('api.exams.submit');
            Route::get('/courses/{courseId}/exams/{id}/attempts/{attemptId}/results', [ExamController::class, 'results'])->name('api.exams.attempts.results');
            Route::post('/courses/{courseId}/exams/{id}/attempts/{attemptId}/grade', [ExamController::class, 'grade'])
                ->middleware('tenant.can:exams.grade')
                ->name('api.exams.grade');
            Route::post('/courses/{courseId}/exams/{id}/publish-grades', [ExamController::class, 'publishGrades'])
                ->middleware('tenant.can:exams.grade')
                ->name('api.exams.publish_grades');

            // Question Banks (R6-3)
            Route::get('/courses/{courseId}/question-banks', [QuestionBankController::class, 'index'])
                ->middleware('tenant.can:question_bank.view')
                ->name('api.question_banks.index');
            Route::post('/courses/{courseId}/question-banks', [QuestionBankController::class, 'store'])
                ->middleware('tenant.can:question_bank.create')
                ->name('api.question_banks.store');
            Route::get('/courses/{courseId}/question-banks/{bankId}', [QuestionBankController::class, 'show'])
                ->middleware('tenant.can:question_bank.view')
                ->name('api.question_banks.show');
            Route::put('/courses/{courseId}/question-banks/{bankId}', [QuestionBankController::class, 'update'])
                ->middleware('tenant.can:question_bank.update')
                ->name('api.question_banks.update');
            Route::delete('/courses/{courseId}/question-banks/{bankId}', [QuestionBankController::class, 'destroy'])
                ->middleware('tenant.can:question_bank.delete')
                ->name('api.question_banks.destroy');
            Route::post('/courses/{courseId}/question-banks/{bankId}/questions', [QuestionBankController::class, 'addQuestion'])
                ->middleware('tenant.can:question_bank.create')
                ->name('api.question_banks.questions.add');
            Route::put('/courses/{courseId}/question-banks/{bankId}/questions/{questionId}', [QuestionBankController::class, 'updateQuestion'])
                ->middleware('tenant.can:question_bank.update')
                ->name('api.question_banks.questions.update');
            Route::delete('/courses/{courseId}/question-banks/{bankId}/questions/{questionId}', [QuestionBankController::class, 'deleteQuestion'])
                ->middleware('tenant.can:question_bank.delete')
                ->name('api.question_banks.questions.delete');

            // Staff list pages with participation and result counters on every row
            Route::get('/assessments/exams-overview', [AssessmentOverviewController::class, 'exams'])
                ->middleware('tenant.can:exams.view')
                ->name('api.assessments.exams_overview');
            Route::get('/assessments/assignments-overview', [AssessmentOverviewController::class, 'assignments'])
                ->middleware('tenant.can:assignments.view')
                ->name('api.assessments.assignments_overview');

            // Staff Grading Inbox (R6-5)
            Route::get('/grading/pending', [GradingInboxController::class, 'pending'])
                ->middleware('tenant.can:exams.grade')
                ->name('api.grading.pending');
            Route::post('/grading/publish-bulk', [GradingInboxController::class, 'bulkPublish'])
                ->middleware('tenant.can:exams.grade')
                ->name('api.grading.bulk_publish');
        });

        // Billing Module (packages, payment requests, subscriptions, entitlements)
        Route::middleware(['tenant.module:billing'])->group(function () {
            // Packages (R3-4)
            Route::get('/packages', [PackageController::class, 'index'])->name('api.packages.index');
            Route::post('/packages', [PackageController::class, 'store'])
                ->middleware('tenant.can:packages.create')
                ->name('api.packages.create');
            Route::get('/packages/course-options', [PackageController::class, 'courseOptions'])->name('api.packages.course_options');
            Route::get('/packages/{id}', [PackageController::class, 'show'])->name('api.packages.show');
            Route::put('/packages/{id}', [PackageController::class, 'update'])
                ->middleware('tenant.can:packages.update')
                ->name('api.packages.update');
            Route::post('/packages/{id}/archive', [PackageController::class, 'archive'])
                ->middleware('tenant.can:packages.delete')
                ->name('api.packages.archive');
            // ADR-012 §7 (SEG-7): instalments
            Route::get('/packages/{id}/instalment-plan', [InstalmentController::class, 'showPlan'])->name('api.packages.instalment_plan.show');
            Route::put('/packages/{id}/instalment-plan', [InstalmentController::class, 'upsertPlan'])
                ->middleware('tenant.can:packages.update')
                ->name('api.packages.instalment_plan.update');
            Route::delete('/packages/{id}/instalment-plan', [InstalmentController::class, 'deletePlan'])
                ->middleware('tenant.can:packages.update')
                ->name('api.packages.instalment_plan.delete');
            Route::get('/me/instalments', [InstalmentController::class, 'mine'])->name('api.me.instalments');
            Route::get('/students/{studentId}/instalments', [InstalmentController::class, 'forStudent'])
                ->middleware('tenant.can:payments.view')
                ->name('api.students.instalments');

            // Payment Requests (R3-3, OD-27)
            Route::get('/billing/pricing', [PaymentRequestController::class, 'pricing'])->name('api.billing.pricing');
            // PAY-SET-1: how students pay this academy (methods + receiving account).
            Route::get('/billing/payment-settings', [PaymentSettingsController::class, 'show'])->name('api.billing.payment_settings.show');
            Route::put('/billing/payment-settings', [PaymentSettingsController::class, 'update'])
                ->middleware('tenant.can:settings.payment_methods')
                ->name('api.billing.payment_settings.update');
            Route::get('/payment-requests', [PaymentRequestController::class, 'index'])->name('api.payments.index');
            Route::post('/payment-requests', [PaymentRequestController::class, 'store'])->name('api.payments.store');
            Route::get('/payment-requests/{id}', [PaymentRequestController::class, 'show'])->name('api.payments.show');
            Route::get('/payment-requests/{id}/proof', [PaymentRequestController::class, 'proof'])->name('api.payments.proof');
            Route::post('/payment-requests/{id}/approve', [PaymentRequestController::class, 'approve'])
                ->middleware('tenant.can:payments.approve')
                ->name('api.payments.approve');
            Route::post('/payment-requests/{id}/reject', [PaymentRequestController::class, 'reject'])
                ->middleware('tenant.can:payments.reject')
                ->name('api.payments.reject');
            // Cash at the centre's desk (offline module only).
            Route::middleware(['tenant.module:offline', 'tenant.can:payments.record_cash'])->group(function () {
                Route::get('/cash-payments/students/{studentId}', [CashPaymentController::class, 'options'])->name('api.cash_payments.options');
                Route::post('/cash-payments', [CashPaymentController::class, 'store'])->name('api.cash_payments.store');
            });
            // PAY-REV-2: the teacher picks which assistants may review their payments.
            Route::get('/me/payment-reviewers', [PaymentReviewerController::class, 'index'])->name('api.payments.reviewers.index');
            Route::post('/me/payment-reviewers', [PaymentReviewerController::class, 'store'])->name('api.payments.reviewers.store');
            Route::delete('/me/payment-reviewers/{staffId}', [PaymentReviewerController::class, 'destroy'])
                ->whereUuid('staffId')
                ->name('api.payments.reviewers.destroy');

            // Subscriptions & Entitlements (R3-4)
            Route::get('/students/{studentId}/subscriptions', [SubscriptionController::class, 'index'])->name('api.students.subscriptions');
            Route::get('/students/{studentId}/entitlements', [EntitlementController::class, 'index'])->name('api.students.entitlements');
            Route::post('/students/{studentId}/entitlements', [EntitlementController::class, 'grant'])
                ->middleware('tenant.can:entitlements.grant')
                ->name('api.students.entitlements.grant');
            Route::post('/entitlements/{id}/revoke', [EntitlementController::class, 'revoke'])
                ->middleware('tenant.can:entitlements.revoke')
                ->name('api.entitlements.revoke');
        });

        // Credentials & Devices Module
        Route::middleware(['tenant.module:credentials'])->group(function () {
            Route::get('/students/{studentId}/credentials', [CredentialController::class, 'index'])->name('api.credentials.index');
            Route::post('/credentials', [CredentialController::class, 'store'])
                ->middleware('tenant.can:credentials.create')
                ->name('api.credentials.store');
            Route::post('/credentials/{id}/activate', [CredentialController::class, 'activate'])->name('api.credentials.activate');
            Route::post('/credentials/verify', [CredentialController::class, 'verify'])
                ->middleware('throttle:auth')
                ->name('api.credentials.verify');
            Route::post('/credentials/{id}/replace-device', [CredentialController::class, 'replaceDevice'])
                ->middleware('tenant.can:credentials.manage_devices')
                ->name('api.credentials.replace_device');
            Route::post('/credentials/{id}/revoke', [CredentialController::class, 'revoke'])
                ->middleware('tenant.can:credentials.revoke')
                ->name('api.credentials.revoke');
            Route::post('/credentials/{id}/request-replacement', [CredentialController::class, 'requestReplacement'])
                ->name('api.credentials.request_replacement');
        });

        // Analytics & Reporting Module
        Route::middleware(['tenant.module:analytics'])->group(function () {
            // Metrics & Dashboards
            Route::get('/metrics', [MetricController::class, 'index'])->middleware('tenant.can:analytics.view')->name('api.metrics.index');
            Route::post('/metrics', [MetricController::class, 'store'])->middleware('tenant.can:analytics.manage')->name('api.metrics.store');
            Route::get('/metrics/{id}', [MetricController::class, 'show'])->middleware('tenant.can:analytics.view')->name('api.metrics.show');
            Route::post('/metrics/{id}/versions', [MetricController::class, 'addVersion'])->middleware('tenant.can:analytics.manage')->name('api.metrics.add_version');
            Route::get('/students/{studentId}/dashboard', [DashboardController::class, 'studentDashboard'])->name('api.students.dashboard');
            Route::post('/students/{studentId}/dashboard/refresh', [DashboardController::class, 'refresh'])
                ->middleware('tenant.can:analytics.manage')
                ->name('api.students.dashboard.refresh');

            // Reporting
            Route::get('/reports', [ReportController::class, 'index'])->name('api.reports.index');
            Route::post('/reports', [ReportController::class, 'store'])->name('api.reports.store');
            // Before /reports/{id}: live numbers for a period.
            Route::get('/reports/overview', [ReportController::class, 'overview'])
                ->middleware('tenant.can:reports.view')
                ->name('api.reports.overview');
            Route::get('/reports/{id}', [ReportController::class, 'show'])->name('api.reports.show');
            Route::get('/reports/{id}/download', [ReportController::class, 'download'])->name('api.reports.download');
            Route::get('/reports/{id}/file', [ReportController::class, 'file'])->name('api.reports.file');

            // Staff analytics (R8-4); scope is checked per resource in the controller
            Route::middleware('tenant.can:analytics.view')->prefix('analytics')->group(function () {
                Route::get('/at-risk', [AnalyticsInsightsController::class, 'atRisk'])->middleware('staff.only:analytics.view')->name('api.analytics.at_risk');
                Route::get('/courses/{id}', [AnalyticsInsightsController::class, 'course'])->middleware('staff.only:analytics.view')->name('api.analytics.course');
                Route::get('/classes/{id}', [AnalyticsInsightsController::class, 'schoolClass'])->middleware('staff.only:analytics.view')->name('api.analytics.class');
            });
        });
    });

    // Provider Webhooks (authenticated via webhook signature verification)
    Route::post('/integrations/webhooks/{provider}', [WebhookController::class, 'handle'])->name('api.integrations.webhook');
});
