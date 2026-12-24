<?php

namespace App\Domain\Access;

use App\Domain\Platform\Services\TenantModuleService;
use App\Models\AccessPolicy;
use App\Models\AccessPolicyChange;
use App\Models\Tenant;
use App\Models\TenantFeature;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantProfile;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;

/**
 * DAC-4: reads, previews, applies and reverts the super admin's rules for one scope.
 *
 * A scope is ['platform', '*'], ['type', <tenant type>] or ['tenant', <tenant id>]. A tenant's modules stay in
 * `tenant_features` (their one source); `rules.modules` holds only what the platform or a type closes.
 * Preview and apply compute the next state with the same code, so what was reviewed is what is saved.
 */
class AccessPolicyService
{
    public function __construct(private readonly TenantModuleService $modules, private readonly AccessImpact $impact) {}

    /** @return array<string, mixed> */
    public function describe(string $scope, string $key): array
    {
        $tenant = $this->tenant($scope, $key);
        $policy = AccessPolicy::where(['scope' => $scope, 'scope_key' => $key])->first();
        $rules = $this->ruleSet($scope, $key, $tenant, null);
        $tenant?->setAccessRules($rules);
        $resolver = new AccessResolver($rules, $tenant);

        return [
            'scope' => $scope,
            'scope_key' => $key,
            'name' => $tenant->name ?? ($scope === AccessPolicy::TYPE ? config("tenant_profiles.types.{$key}.label") : 'المنصة كلها'),
            'tenant_type' => $tenant->type ?? ($scope === AccessPolicy::TYPE ? $key : null),
            'version' => $policy?->version ?? 0,
            'rules' => (object) ($policy?->rules ?? []),
            'pages' => array_map(fn (array $p, string $k) => ['key' => $k] + $resolver->state($k), AccessRegistry::pages(), array_keys(AccessRegistry::pages())),
            'modules' => array_map(fn (string $m) => $this->moduleState($m, $rules, $tenant), TenantModuleService::keys()),
            'closed_permissions' => $rules->closedPermissions(),
            'labels' => (object) $rules->labels(),
            'order' => (object) $rules->order(),
            'gate_mode' => config('access.gate_mode'),
        ];
    }

    /**
     * @param  array<string, mixed>  $input  changes, labels, order, copy_from
     * @return array<string, mixed>
     */
    public function preview(string $scope, string $key, array $input): array
    {
        $tenant = $this->tenant($scope, $key);
        $policy = AccessPolicy::where(['scope' => $scope, 'scope_key' => $key])->first();

        return $this->plan($scope, $key, $tenant, $policy, $input)['preview'];
    }

    /** @return array<string, mixed> the preview of what was applied, with the change id and the new version */
    public function apply(string $scope, string $key, array $input, int $version, string $reason, string $actorId): array
    {
        $done = DB::transaction(function () use ($scope, $key, $input, $version, $reason, $actorId) {
            $tenant = $this->tenant($scope, $key, lock: true);
            $policy = AccessPolicy::where(['scope' => $scope, 'scope_key' => $key])->lockForUpdate()->first();
            if (($policy?->version ?? 0) !== $version) {
                throw new AccessPolicyException('ACCESS_VERSION_CONFLICT', 'شخص آخر غيّر هذه الإعدادات بعد ما فتحتها. راجع الحالة الجديدة ثم أعد المحاولة.', 409, ['version' => $policy?->version ?? 0]);
            }
            $plan = $this->plan($scope, $key, $tenant, $policy, $input);
            if ($plan['preview']['blocked'] !== []) {
                throw new AccessPolicyException($plan['preview']['blocked'][0]['code'], $plan['preview']['blocked'][0]['message'], 422, ['blocked' => $plan['preview']['blocked']]);
            }
            if ($plan['before'] === $plan['after']) {
                throw new AccessPolicyException('ACCESS_NOTHING_CHANGED', 'لا يوجد تغيير للحفظ.');
            }

            $next = $version + 1;
            // Two first saves at once: the unique index stops the second one.
            AccessPolicy::updateOrCreate(['scope' => $scope, 'scope_key' => $key], ['rules' => $plan['rules'], 'version' => $next]);
            if ($plan['modules'] !== null) {
                $this->modules->update($key, $plan['modules']);
            }
            $change = AccessPolicyChange::create(['scope' => $scope, 'scope_key' => $key, 'before' => $plan['before'], 'after' => $plan['after'], 'version' => $next,
                'reason' => $reason, 'actor_id' => $actorId, 'reverts_id' => $input['reverts_id'] ?? null, 'created_at' => now()]);

            return ['change_id' => $change->id, 'version' => $next] + $plan['preview'];
        });

        AuditLogger::log(
            action: isset($input['reverts_id']) ? 'platform.access.reverted' : 'platform.access.applied',
            tenantId: $scope === AccessPolicy::TENANT ? $key : null,
            entityType: 'AccessPolicy',
            entityId: "{$scope}:{$key}",
            payload: ['change_id' => $done['change_id'], 'reason' => $reason, 'closes' => array_column($done['closes'], 'key'), 'opens' => array_column($done['opens'], 'key')],
            actorType: 'platform_user',
            actorId: $actorId,
        );

        return $done;
    }

    /** What undoing one change means now: only the values it set, and only while they are still as it left them. */
    public function revertInput(AccessPolicyChange $change): array
    {
        $policy = AccessPolicy::where(['scope' => $change->scope, 'scope_key' => $change->scope_key])->first();
        $tenant = $this->tenant($change->scope, $change->scope_key);
        $current = $this->snapshot($policy?->rules ?? [], $tenant);
        $rules = $current;
        foreach (self::sections($change->before, $change->after) as $section => $keys) {
            foreach ($keys as $key) {
                $was = $change->before[$section][$key] ?? null;
                $became = $change->after[$section][$key] ?? null;
                if ($was == $became) {
                    continue;
                }
                if (($current[$section][$key] ?? null) != $became) {
                    throw new AccessPolicyException('ACCESS_REVERT_CONFLICT', 'تغيّر نفس الإعداد بعد هذا التعديل، فلا يمكن التراجع عنه تلقائياً. عدّله من الشاشة.', 409, ['section' => $section, 'key' => $key]);
                }
                if ($was === null) {
                    unset($rules[$section][$key]);
                } else {
                    $rules[$section][$key] = $was;
                }
            }
        }

        return ['replace' => $rules, 'reverts_id' => $change->id];
    }

    /** @return array{rules: array, modules: ?list<string>, before: array, after: array, preview: array<string, mixed>} */
    private function plan(string $scope, string $key, ?Tenant $tenant, ?AccessPolicy $policy, array $input): array
    {
        $before = $this->snapshot($policy?->rules ?? [], $tenant);
        $after = $this->next($before, $input, $tenant);
        $blocked = $this->blocked($before, $after, $scope, $key, $tenant);

        $rules = array_filter(array_diff_key($after, ['tenant_modules' => 1]), fn ($values) => $values !== []);
        $size = strlen(json_encode($rules));
        if ($size > config('access.max_rules_bytes')) {
            $blocked[] = ['code' => 'ACCESS_RULES_TOO_LARGE', 'message' => 'الإعدادات كبيرة جداً. قلّل الرسائل المخصصة أو استخدم قفل الموديول بدلاً من صفحاته.', 'key' => null];
        }

        $modulesAfter = $tenant ? array_keys(array_filter($after['tenant_modules'])) : null;
        $oldRules = $this->ruleSet($scope, $key, $tenant, null);
        $newRules = $this->ruleSet($scope, $key, $tenant, $rules);
        $was = new AccessResolver($oldRules, $tenant ? (clone $tenant)->setAccessRules($oldRules) : null);
        $now = new AccessResolver($newRules, $tenant ? $this->withModules($tenant, $modulesAfter)->setAccessRules($newRules) : null);

        return [
            'rules' => $rules,
            'modules' => $tenant && $before['tenant_modules'] !== $after['tenant_modules'] ? $modulesAfter : null,
            'before' => $before,
            'after' => $after,
            'preview' => ['version' => $policy?->version ?? 0, 'blocked' => $blocked, 'size_bytes' => $size]
                + $this->impact->between($was, $now, $before, $after, $scope, $key, $tenant),
        ];
    }

    /** Everything a change can touch, in one comparable shape. */
    private function snapshot(array $rules, ?Tenant $tenant): array
    {
        $shape = [];
        foreach ([...AccessRuleSet::SECTIONS, 'labels', 'order'] as $section) {
            $shape[$section] = is_array($rules[$section] ?? null) ? $rules[$section] : [];
            ksort($shape[$section]);
        }
        $shape['tenant_modules'] = $tenant ? array_combine(TenantModuleService::keys(), array_map(fn ($m) => $tenant->featureEnabled($m), TenantModuleService::keys())) : [];

        return $shape;
    }

    private function next(array $current, array $input, ?Tenant $tenant): array
    {
        if (isset($input['replace'])) {
            $next = $input['replace'] + $current;
        } elseif (isset($input['copy_from'])) {
            $source = Tenant::with('features')->findOrFail($input['copy_from']);
            $next = $this->snapshot(AccessPolicy::where(['scope' => AccessPolicy::TENANT, 'scope_key' => $source->id])->first()?->rules ?? [], $source);
            foreach (TenantProfile::forcedDisabledModules($tenant->type) as $module) {
                $next['tenant_modules'][$module] = false;
            }
        } else {
            $next = $current;
        }

        foreach ($input['changes'] ?? [] as $change) {
            ['section' => $section, 'key' => $key, 'state' => $state] = $change;
            if ($section === 'modules' && $tenant) {
                if ($state !== 'inherit') {
                    $next['tenant_modules'][$key] = $state === 'open';
                }
                // "open" here must also win over a type that closes the module.
                unset($next['modules'][$key]);
                if ($state === 'open' && AccessRuleSet::forType($tenant->type)->closes('modules', $key)) {
                    $next['modules'][$key] = ['state' => 'open'];
                }

                continue;
            }
            unset($next[$section][$key]);
            if ($state !== 'inherit') {
                $next[$section][$key] = array_filter(['state' => $state, 'message' => $state === 'closed' ? ($change['message'] ?? null) : null, 'from' => $change['from'] ?? null, 'until' => $change['until'] ?? null]);
            }
        }
        foreach (['labels', 'order'] as $section) {
            foreach ($input[$section] ?? [] as $key => $value) {
                unset($next[$section][$key]);
                if ($value !== null && $value !== '') {
                    $next[$section][$key] = $value;
                }
            }
        }
        foreach (array_keys($next) as $section) {
            if ($section !== 'tenant_modules') {
                ksort($next[$section]);
            }
        }

        return $next;
    }

    /** @return list<array{code: string, message: string, key: ?string}> */
    private function blocked(array $before, array $after, string $scope, string $scopeKey, ?Tenant $tenant): array
    {
        $blocked = [];
        foreach ($after['pages'] as $key => $rule) {
            if (AccessRegistry::page($key)['locked'] ?? true) {
                $blocked[] = ['code' => 'ACCESS_PAGE_LOCKED', 'message' => 'هذه الصفحة لا تُقفل حتى لا يُغلق باب الدخول على أحد.', 'key' => $key];
            }
        }
        if (isset($after['modules']['core'])) {
            $blocked[] = ['code' => 'ACCESS_MODULE_LOCKED', 'message' => 'النظام الأساسي لا يُقفل.', 'key' => 'core'];
        }
        if ($scope === AccessPolicy::PLATFORM && array_filter($after['modules'], fn ($r) => ($r['state'] ?? null) === 'open')) {
            $blocked[] = ['code' => 'ACCESS_MODULE_PER_TENANT', 'message' => 'فتح الموديول يكون لكل مؤسسة على حدة.', 'key' => null];
        }
        if ($tenant) {
            if (! $after['tenant_modules']['core']) {
                $blocked[] = ['code' => 'ACCESS_MODULE_LOCKED', 'message' => 'النظام الأساسي لا يُقفل.', 'key' => 'core'];
            }
            foreach (TenantProfile::forcedDisabledModules($tenant->type) as $module) {
                if ($after['tenant_modules'][$module] ?? false) {
                    $blocked[] = ['code' => 'ACCESS_MODULE_NOT_FOR_TYPE', 'message' => 'هذا الموديول غير متاح لهذا النوع من الحسابات.', 'key' => $module];
                }
            }
            if ($tenant->auth_mode === 'coupon' && ($before['tenant_modules']['credentials'] ?? false) && ! ($after['tenant_modules']['credentials'] ?? false)) {
                $blocked[] = ['code' => TenantModuleService::REQUIRED_BY_AUTH_MODE, 'message' => TenantModuleService::CREDENTIALS_REQUIRED_MESSAGE, 'key' => 'credentials'];
            }
        }
        // A type or platform rule must not lock out academies whose only way in is the code.
        if (! $tenant && ($after['modules']['credentials']['state'] ?? null) === 'closed' && ($before['modules']['credentials']['state'] ?? null) !== 'closed') {
            $coupon = Tenant::where('auth_mode', 'coupon')->when($scope === AccessPolicy::TYPE, fn ($q) => $q->where('type', $scopeKey))->count();
            if ($coupon > 0) {
                $blocked[] = ['code' => TenantModuleService::REQUIRED_BY_AUTH_MODE, 'message' => "يوجد {$coupon} مؤسسة الدخول فيها بالكود فقط. غيّر طريقة الدخول فيها أولاً.", 'key' => 'credentials'];
            }
        }

        return $blocked;
    }

    /** @param  array<string, mixed>|null  $rules  what this scope would hold; null = what it holds now */
    private function ruleSet(string $scope, string $key, ?Tenant $tenant, ?array $rules): AccessRuleSet
    {
        $type = $tenant->type ?? ($scope === AccessPolicy::TYPE ? $key : null);
        $rows = AccessPolicy::query()->where('scope', AccessPolicy::PLATFORM)
            ->when($type, fn ($q) => $q->orWhere(fn ($t) => $t->where('scope', AccessPolicy::TYPE)->where('scope_key', $type)))
            ->when($tenant, fn ($q) => $q->orWhere(fn ($t) => $t->where('scope', AccessPolicy::TENANT)->where('scope_key', $tenant->id)))
            ->get()->map(fn (AccessPolicy $p) => ['scope' => $p->scope, 'rules' => $p->getRawOriginal('rules'), 'version' => $p->version]);
        if ($rules !== null) {
            $rows = $rows->reject(fn ($row) => $row['scope'] === $scope)->push(['scope' => $scope, 'rules' => $rules]);
        }

        return new AccessRuleSet($rows);
    }

    private function withModules(Tenant $tenant, array $enabled): Tenant
    {
        return (clone $tenant)->setRelation('features', new Collection(array_map(
            fn (string $m) => new TenantFeature(['feature_key' => $m, 'enabled' => in_array($m, $enabled, true)]),
            TenantModuleService::keys()
        )));
    }

    private function moduleState(string $module, AccessRuleSet $rules, ?Tenant $tenant): array
    {
        $rule = $rules->decision('modules', $module);

        return [
            'key' => $module,
            'enabled' => $tenant?->featureEnabled($module),
            'open' => $tenant ? $tenant->hasFeature($module) : ! $rules->closes('modules', $module),
            'closed_by' => $rule && ! $rule['open'] ? $rule['scope'] : null,
            'allowed' => ! $tenant || ! in_array($module, TenantProfile::forcedDisabledModules($tenant->type), true),
        ];
    }

    private function tenant(string $scope, string $key, bool $lock = false): ?Tenant
    {
        return $scope === AccessPolicy::TENANT
            ? Tenant::with('features')->when($lock, fn ($q) => $q->lockForUpdate())->findOrFail($key)
            : null;
    }

    /** @return array<string, list<string>> */
    private static function sections(array $before, array $after): array
    {
        $sections = [];
        foreach (array_unique([...array_keys($before), ...array_keys($after)]) as $section) {
            $sections[$section] = array_values(array_unique([...array_keys($before[$section] ?? []), ...array_keys($after[$section] ?? [])]));
        }

        return $sections;
    }
}
