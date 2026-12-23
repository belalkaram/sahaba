<?php

use App\Domain\Integrations\Exceptions\ProviderException;
use App\Domain\Integrations\Exceptions\ProviderTimeoutException;
use App\Domain\Integrations\Google\Drive\StorageFullException;
use App\Domain\Integrations\Google\GoogleNotConnectedException;
use App\Http\Middleware\EnsureCourseInScope;
use App\Http\Middleware\IdentityAuthenticate;
use App\Http\Middleware\IdentityEnabled;
use App\Http\Middleware\PlatformAuthenticate;
use App\Http\Middleware\RequestCorrelationMiddleware;
use App\Http\Middleware\ResolveDialect;
use App\Http\Middleware\SecurityHeadersMiddleware;
use App\Http\Middleware\TenantAuthenticate;
use App\Http\Middleware\TenantAuthorize;
use App\Http\Middleware\TenantModuleMiddleware;
use App\Http\Middleware\TenantResolutionMiddleware;
use App\Support\ApiResponse;
use App\Tenancy\Exceptions\TenantInactiveException;
use App\Tenancy\Exceptions\TenantNotFoundException;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Auth\AuthenticationException;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Exceptions\ThrottleRequestsException;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;
use Symfony\Component\HttpKernel\Exception\MethodNotAllowedHttpException;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;
use Symfony\Component\HttpKernel\Exception\TooManyRequestsHttpException;

$trustedProxies = array_values(array_filter(array_map(
    static fn (string $proxy): string => trim($proxy),
    explode(',', (string) env('TRUSTED_PROXIES', '127.0.0.1,::1'))
)));

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        apiPrefix: 'api/v1',
    )
    ->withMiddleware(function (Middleware $middleware) use ($trustedProxies): void {
        $middleware->trustProxies(at: $trustedProxies === ['*'] ? '*' : $trustedProxies);
        $middleware->prepend(SecurityHeadersMiddleware::class);
        $middleware->prepend(RequestCorrelationMiddleware::class);
        $middleware->appendToGroup('api', ResolveDialect::class);
        $middleware->appendToGroup('api', 'throttle:api');
        $middleware->alias([
            'tenant' => TenantResolutionMiddleware::class,
            'tenant.auth' => TenantAuthenticate::class,
            'tenant.can' => TenantAuthorize::class,
            'tenant.module' => TenantModuleMiddleware::class, // R1-A5: Organization module gate
            'course.scope' => EnsureCourseInScope::class,     // R-AUD-1: /courses/{courseId}/... is in the caller's scope
            'identity.enabled' => IdentityEnabled::class,       // ADR-003: closed until IDENTITY_ENABLED
            'identity.auth' => IdentityAuthenticate::class,       // ADR-003: platform-level identity session
            'platform.auth' => PlatformAuthenticate::class,   // R0-1 interim; replaced by real platform tokens in R1-A9
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn () => true);

        $exceptions->render(function (TenantNotFoundException $e) {
            return ApiResponse::error(
                code: 'TENANT_NOT_FOUND',
                message: 'The requested tenant could not be found.',
                status: Response::HTTP_NOT_FOUND
            );
        });

        $exceptions->render(function (TenantInactiveException $e) {
            return ApiResponse::error(
                code: 'TENANT_INACTIVE',
                message: 'The tenant account is currently inactive.',
                status: Response::HTTP_FORBIDDEN
            );
        });

        // Ordered most-specific first because StorageFull, GoogleNotConnected, and ProviderTimeout extend ProviderException.
        $exceptions->render(function (StorageFullException $e) {
            return ApiResponse::error(
                code: 'STORAGE_FULL',
                message: 'لا توجد مساحة كافية في حسابات تخزين Google Drive لهذا الملف. تواصل مع إدارة المنصة.',
                status: Response::HTTP_CONFLICT
            );
        });

        $exceptions->render(function (GoogleNotConnectedException $e) {
            return ApiResponse::error(
                code: 'GOOGLE_NOT_CONNECTED',
                message: 'لا يوجد تخزين Google Drive متصل حالياً. اربط حساب Google Drive للمنصة أو للمؤسسة لتفعيل رفع الملفات.',
                status: Response::HTTP_CONFLICT
            );
        });

        $exceptions->render(function (ProviderTimeoutException $e) {
            return ApiResponse::error(
                code: 'PROVIDER_TIMEOUT',
                message: 'انتهت مهلة الاتصال بخدمة Google Drive. حاول مرة أخرى بعد قليل.',
                status: Response::HTTP_GATEWAY_TIMEOUT
            );
        });

        $exceptions->render(function (ProviderException $e) {
            $isInvalid = $e->getCode() === Response::HTTP_UNPROCESSABLE_ENTITY;

            return ApiResponse::error(
                code: $isInvalid ? 'INVALID_UPLOAD' : 'PROVIDER_ERROR',
                message: $e->getMessage() ?: 'تعذّر إتمام العملية مع مزوّد التخزين.',
                status: $isInvalid ? Response::HTTP_UNPROCESSABLE_ENTITY : Response::HTTP_BAD_GATEWAY
            );
        });

        $exceptions->render(function (ValidationException $e) {
            return ApiResponse::error(
                code: 'VALIDATION_FAILED',
                message: 'The given data was invalid.',
                status: Response::HTTP_UNPROCESSABLE_ENTITY,
                details: $e->errors()
            );
        });

        $exceptions->render(function (AuthenticationException $e) {
            return ApiResponse::error(
                code: 'UNAUTHENTICATED',
                message: 'Unauthenticated.',
                status: Response::HTTP_UNAUTHORIZED
            );
        });

        $exceptions->render(function (AuthorizationException|AccessDeniedHttpException $e) {
            return ApiResponse::error(
                code: 'FORBIDDEN',
                message: $e->getMessage() ?: 'This action is unauthorized.',
                status: Response::HTTP_FORBIDDEN
            );
        });

        $exceptions->render(function (ModelNotFoundException|NotFoundHttpException $e) {
            return ApiResponse::error(
                code: 'RESOURCE_NOT_FOUND',
                message: 'The requested resource was not found.',
                status: Response::HTTP_NOT_FOUND
            );
        });

        $exceptions->render(function (MethodNotAllowedHttpException $e) {
            return ApiResponse::error(
                code: 'METHOD_NOT_ALLOWED',
                message: 'Method not allowed for this route.',
                status: Response::HTTP_METHOD_NOT_ALLOWED
            );
        });

        $exceptions->render(function (ThrottleRequestsException|TooManyRequestsHttpException $e) {
            $headers = array_filter(
                $e->getHeaders(),
                static fn ($v, $k): bool => is_string($k) && (is_string($v) || is_numeric($v)),
                ARRAY_FILTER_USE_BOTH
            );

            return ApiResponse::error(
                code: 'RATE_LIMIT_EXCEEDED',
                message: 'Too many requests. Please try again later.',
                status: Response::HTTP_TOO_MANY_REQUESTS,
                headers: array_map(static fn ($v): string => (string) $v, $headers)
            );
        });

        $exceptions->render(function (HttpException $e) {
            $status = $e->getStatusCode();
            $code = match ($status) {
                400 => 'BAD_REQUEST',
                401 => 'UNAUTHENTICATED',
                403 => 'FORBIDDEN',
                404 => 'RESOURCE_NOT_FOUND',
                405 => 'METHOD_NOT_ALLOWED',
                409 => 'CONFLICT',
                422 => 'VALIDATION_FAILED',
                429 => 'RATE_LIMIT_EXCEEDED',
                default => $status >= 500 ? 'INTERNAL_SERVER_ERROR' : 'HTTP_ERROR_'.$status,
            };

            if ($status >= 500) {
                Log::error('HTTP server exception', [
                    'status' => $status,
                    'exception' => $e::class,
                    'message' => $e->getMessage(),
                ]);
            }

            $message = $status >= 500
                ? 'An unexpected server error occurred.'
                : ($e->getMessage() ?: Response::$statusTexts[$status] ?? 'HTTP Error');

            return ApiResponse::error(
                code: $code,
                message: $message,
                status: $status
            );
        });

        $exceptions->render(function (Throwable $e) {
            $exposeDebug = (bool) config('app.debug', false) && ! app()->isProduction();

            return ApiResponse::error(
                code: 'INTERNAL_SERVER_ERROR',
                message: $exposeDebug ? $e->getMessage() : 'An unexpected server error occurred.',
                status: Response::HTTP_INTERNAL_SERVER_ERROR,
                details: $exposeDebug ? [
                    'exception' => get_class($e),
                    'file' => $e->getFile(),
                    'line' => $e->getLine(),
                ] : []
            );
        });
    })->create();
