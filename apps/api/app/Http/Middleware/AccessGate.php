<?php

namespace App\Http\Middleware;

use App\Domain\Access\AccessPayload;
use App\Domain\Access\AccessRegistry;
use App\Domain\Access\AccessResolver;
use App\Domain\Access\AccessRuleSet;
use App\Domain\Assessment\Services\OpenAttemptExemption;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Support\ApiResponse;
use App\Tenancy\TenantContext;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Symfony\Component\HttpFoundation\Response;

/**
 * DAC-3: refuses an API route when every page it serves is closed to the caller.
 *
 * `access.gate` reads the pages from the registry by route name (tenant and platform routes behind sign-in);
 * `access.gate:<page>` names the page of a public route. A page that is closed only because its module is off is left
 * to `tenant.module`, which answers MODULE_DISABLED. ACCESS_GATE_MODE: enforce | report (log only) | off.
 */
class AccessGate
{
    public const VERSION_HEADER = 'X-Access-Version';

    public function __construct(private readonly TenantContext $context, private readonly OpenAttemptExemption $openAttempt) {}

    public function handle(Request $request, Closure $next, ?string $page = null): Response
    {
        $mode = config('access.gate_mode', 'enforce');
        $user = $request->user();
        $user = $user instanceof TenantUser ? $user : null;
        $tenant = $this->context->getTenant();

        $refusal = $mode === 'off' ? null : $this->refusal($request, $user, $tenant, $page);
        if ($refusal !== null) {
            Log::info('access.refused', ['mode' => $mode, 'route' => $request->route()?->getName(), 'code' => $refusal['code'], 'page' => $refusal['details']['page'] ?? null]);
        }
        $response = $refusal !== null && $mode === 'enforce'
            ? ApiResponse::error($refusal['code'], $refusal['message'], Response::HTTP_FORBIDDEN, $refusal['details'])
            : $next($request);

        if ($user !== null && $tenant !== null) {
            $response->headers->set(self::VERSION_HEADER, AccessPayload::for($user, $tenant)['version']);
        }

        return $response;
    }

    /** @return array{code: string, message: string, details: array<string, mixed>}|null */
    private function refusal(Request $request, ?TenantUser $user, ?Tenant $tenant, ?string $page): ?array
    {
        if ($page === null) {
            $route = AccessRegistry::route($request->route()?->getName());
            if ($route === null) {
                return $this->no('ACCESS_NOT_MAPPED', 'هذا المسار غير مسجل في نظام الصلاحيات.');
            }
            if (isset($route['exempt'])) {
                return null;
            }
            $pages = $route['pages'];
        } else {
            $pages = [$page];
        }

        if ($user !== null) {
            $portals = AccessRegistry::portalOf((string) $user->type);
            $mine = array_values(array_filter($pages, fn ($key) => array_intersect($portals, AccessRegistry::page($key)['portals'] ?? []) !== []));
            $pages = $mine ?: $pages;
        }

        $resolver = $tenant !== null ? AccessResolver::for($tenant) : new AccessResolver(AccessRuleSet::forPlatform());
        $closed = null;
        $hidden = false;
        foreach ($pages as $key) {
            $state = $resolver->state($key);
            if ($state['open']) {
                if ($user === null || ! AccessResolver::isHidden($user, $key)) {
                    return null;
                }
                $hidden = true;
            } elseif ($state['reason'] !== 'module') {
                $closed ??= ['page' => $key] + $state;
            }
        }

        if ($closed === null && ! $hidden) {
            return null; // only modules are off
        }
        if ($user !== null && $closed !== null && $this->openAttempt->allows($request, OpenAttemptExemption::MODULE)) {
            return null;
        }

        return $closed !== null
            ? $this->no('PAGE_CLOSED', $closed['message'] ?: 'هذه الصفحة مقفولة حالياً من إدارة المنصة.', ['page' => $closed['page'], 'until' => $closed['until']])
            : $this->no('FORBIDDEN', 'هذه الصفحة غير متاحة لحسابك.', ['page' => $pages[0]]);
    }

    private function no(string $code, string $message, array $details = []): array
    {
        return compact('code', 'message', 'details');
    }
}
