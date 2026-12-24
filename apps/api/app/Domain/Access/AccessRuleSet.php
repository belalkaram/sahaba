<?php

namespace App\Domain\Access;

use App\Models\AccessPolicy;
use App\Models\Tenant;
use Carbon\CarbonImmutable;

/**
 * DAC-3: the exceptions that apply to one tenant, merged at read time.
 *
 * A closure by the platform wins over everything. Between the tenant type and the tenant, the tenant wins.
 * Rules look like: {pages|modules|permissions: {key: {state: open|closed, from?, until?, message?}}, labels, order}.
 * Anything unreadable counts as closed: a damaged row must never open what the platform closed.
 */
final class AccessRuleSet
{
    public const SECTIONS = ['pages', 'modules', 'permissions'];

    /** @var array<string, array<string, mixed>> scope => rules */
    private array $rules = [];

    /** @var array<string, int> */
    private array $versions = [];

    private bool $corrupt = false;

    /** @var array<string, array<string, array{open: bool, scope: string, message: ?string, until: ?string}>> */
    private array $decided = [];

    /** @param  iterable<array{scope: string, rules: mixed, version?: int}>  $rows */
    public function __construct(iterable $rows = [])
    {
        foreach ($rows as $row) {
            $rules = is_string($row['rules'] ?? null) ? json_decode($row['rules'], true) : ($row['rules'] ?? null);
            if (! is_array($rules) || array_filter(self::SECTIONS, fn ($s) => isset($rules[$s]) && ! is_array($rules[$s]))) {
                $this->corrupt = true;

                continue;
            }
            $this->rules[$row['scope']] = $rules;
            $this->versions[$row['scope']] = (int) ($row['version'] ?? 0);
        }
    }

    public static function forTenant(Tenant $tenant): self
    {
        return new self(self::queryFor((string) $tenant->type, (string) $tenant->id));
    }

    public static function forPlatform(): self
    {
        return new self(AccessPolicy::where('scope', AccessPolicy::PLATFORM)->get()->map->only(['scope', 'rules', 'version']));
    }

    public static function forType(string $type): self
    {
        return new self(self::queryFor($type, null));
    }

    /**
     * Loads the rules of many tenants with one query, for lists that check a page per tenant.
     *
     * @param  iterable<Tenant>  $tenants
     */
    public static function preload(iterable $tenants): void
    {
        $tenants = collect($tenants);
        if ($tenants->isEmpty()) {
            return;
        }
        $rows = AccessPolicy::query()
            ->whereIn('scope', [AccessPolicy::PLATFORM, AccessPolicy::TYPE])
            ->orWhere(fn ($q) => $q->where('scope', AccessPolicy::TENANT)->whereIn('scope_key', $tenants->map(fn (Tenant $t) => (string) $t->id)->all()))
            ->get()
            ->map(fn (AccessPolicy $p) => ['scope' => $p->scope, 'key' => (string) $p->scope_key, 'rules' => $p->getRawOriginal('rules'), 'version' => $p->version]);

        foreach ($tenants as $tenant) {
            $tenant->setAccessRules(new self($rows->filter(fn (array $row) => match ($row['scope']) {
                AccessPolicy::TYPE => $row['key'] === (string) $tenant->type,
                AccessPolicy::TENANT => $row['key'] === (string) $tenant->id,
                default => true,
            })->all()));
        }
    }

    private static function queryFor(string $type, ?string $tenantId): array
    {
        return AccessPolicy::query()
            ->where('scope', AccessPolicy::PLATFORM)
            ->orWhere(fn ($q) => $q->where('scope', AccessPolicy::TYPE)->where('scope_key', $type))
            ->when($tenantId !== null, fn ($q) => $q->orWhere(fn ($t) => $t->where('scope', AccessPolicy::TENANT)->where('scope_key', $tenantId)))
            ->get()
            // The raw column, so an unreadable value is seen as damaged instead of empty.
            ->map(fn (AccessPolicy $p) => ['scope' => $p->scope, 'rules' => $p->getRawOriginal('rules'), 'version' => $p->version])
            ->all();
    }

    public function isEmpty(): bool
    {
        return ! $this->corrupt && $this->rules === [];
    }

    public function isCorrupt(): bool
    {
        return $this->corrupt;
    }

    public function version(string $scope): int
    {
        return $this->versions[$scope] ?? 0;
    }

    /** @return array{open: bool, scope: string, message: ?string, until: ?string}|null null = no rule applies now */
    public function decision(string $section, string $key): ?array
    {
        if ($this->corrupt) {
            return ['open' => false, 'scope' => 'corrupt', 'message' => null, 'until' => null];
        }
        if ($this->rules === []) {
            return null;
        }
        if (array_key_exists($key, $this->decided[$section] ?? [])) {
            return $this->decided[$section][$key] ?: null;
        }

        $platform = $this->active(AccessPolicy::PLATFORM, $section, $key);
        $found = $platform !== null && ! $platform['open']
            ? $platform
            : ($this->active(AccessPolicy::TENANT, $section, $key) ?? $this->active(AccessPolicy::TYPE, $section, $key));

        $this->decided[$section][$key] = $found ?? [];

        return $found;
    }

    public function closes(string $section, string $key): bool
    {
        $decision = $this->decision($section, $key);

        return $decision !== null && ! $decision['open'];
    }

    /** @return list<string> permissions above this tenant's ceiling */
    public function closedPermissions(): array
    {
        if ($this->isEmpty()) {
            return [];
        }
        $keys = $this->corrupt ? array_keys(config('authorization.permissions', [])) : [];
        foreach ($this->rules as $rules) {
            $keys = [...$keys, ...array_keys($rules['permissions'] ?? [])];
        }

        return array_values(array_filter(array_unique($keys), fn ($key) => $this->closes('permissions', (string) $key)));
    }

    /** @return array<string, string> page => name shown instead of the registry's */
    public function labels(): array
    {
        return $this->presentation('labels');
    }

    /** @return array<string, int> */
    public function order(): array
    {
        return $this->presentation('order');
    }

    private function presentation(string $name): array
    {
        $merged = [];
        foreach ([AccessPolicy::PLATFORM, AccessPolicy::TYPE, AccessPolicy::TENANT] as $scope) {
            $values = $this->rules[$scope][$name] ?? [];
            $merged = is_array($values) ? [...$merged, ...$values] : $merged;
        }

        return $merged;
    }

    /** @return array{open: bool, scope: string, message: ?string, until: ?string}|null */
    private function active(string $scope, string $section, string $key): ?array
    {
        $rule = $this->rules[$scope][$section][$key] ?? null;
        if ($rule === null) {
            return null;
        }
        $state = is_array($rule) ? ($rule['state'] ?? null) : null;
        if (! in_array($state, ['open', 'closed'], true)) {
            return ['open' => false, 'scope' => $scope, 'message' => null, 'until' => null];
        }

        // The schedule is read against the clock on every request: no job has to run on time.
        $now = CarbonImmutable::now();
        $from = isset($rule['from']) ? rescue(fn () => CarbonImmutable::parse($rule['from']), null, false) : null;
        $until = isset($rule['until']) ? rescue(fn () => CarbonImmutable::parse($rule['until']), null, false) : null;
        if (($from && $now->lt($from)) || ($until && $now->gte($until))) {
            return null;
        }

        return [
            'open' => $state === 'open',
            'scope' => $scope,
            'message' => isset($rule['message']) ? (string) $rule['message'] : null,
            'until' => $until?->toIso8601String(),
        ];
    }
}
