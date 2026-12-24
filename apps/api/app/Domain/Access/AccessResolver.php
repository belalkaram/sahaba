<?php

namespace App\Domain\Access;

use App\Models\Tenant;
use App\Models\TenantUser;

/**
 * DAC-3: the single answer to "is this page open?" for the API gate, /auth/me and the super admin's console.
 *
 * Order: locked pages are always open → the module → a rule on the page itself → its parent → the pages it requires.
 * A page never opens a module, and a module that is merely off closes only its own pages (as before DAC-3).
 */
final class AccessResolver
{
    public const OPEN = ['open' => true, 'reason' => null, 'by' => null, 'message' => null, 'until' => null];

    /** @var array<string, array{open: bool, reason: ?string, by: ?string, message: ?string, until: ?string}> */
    private array $states = [];

    public function __construct(private readonly AccessRuleSet $rules, private readonly ?Tenant $tenant = null) {}

    public static function for(Tenant $tenant): self
    {
        return new self($tenant->accessRules(), $tenant);
    }

    /** @return array{open: bool, reason: ?string, by: ?string, message: ?string, until: ?string} */
    public function state(string $key): array
    {
        return $this->states[$key] ??= $this->resolve($key, []);
    }

    public function isOpen(string $key): bool
    {
        return $this->state($key)['open'];
    }

    /** @return array<string, array{open: bool, reason: ?string, by: ?string, message: ?string, until: ?string}> */
    public function closed(?array $portals = null): array
    {
        $closed = [];
        foreach (AccessRegistry::pages() as $key => $page) {
            if ($portals !== null && array_intersect($portals, $page['portals']) === []) {
                continue;
            }
            $state = $this->state($key);
            if (! $state['open']) {
                $closed[$key] = $state;
            }
        }

        return $closed;
    }

    /** Hidden for this person: every one of their roles hides it, or it is hidden for them alone. An owner sees all. */
    public static function isHidden(TenantUser $user, string $key): bool
    {
        for ($page = AccessRegistry::page($key); $page !== null; $page = AccessRegistry::page($key)) {
            if (! $page['locked'] && in_array($key, $user->hiddenPages(), true)) {
                return true;
            }
            if (! isset($page['parent'])) {
                return false;
            }
            $key = $page['parent'];
        }

        return false;
    }

    /** @param  list<string>  $path pages being resolved, so a cycle ends instead of looping (a test forbids cycles) */
    private function resolve(string $key, array $path): array
    {
        $page = AccessRegistry::page($key);
        if ($page === null) {
            return $this->shut('unknown');
        }
        if ($page['locked'] || in_array($key, $path, true)) {
            return self::OPEN;
        }

        $module = $page['module'];
        if ($module !== null && $this->tenant !== null && ! $this->tenant->hasFeature($module)) {
            $rule = $this->rules->decision('modules', $module);

            return $this->shut('module', $module, $rule && ! $rule['open'] ? $rule : null);
        }
        if ($module !== null && $this->tenant === null && $this->rules->closes('modules', $module)) {
            return $this->shut('module', $module, $this->rules->decision('modules', $module));
        }
        $any = $page['any_module'] ?? [];
        if ($any !== [] && array_filter($any, fn ($m) => $this->tenant?->hasFeature($m) ?? ! $this->rules->closes('modules', $m)) === []) {
            return $this->shut('module', $any[0]);
        }
        if ($this->rules->isEmpty()) {
            return self::OPEN;
        }

        $rule = $this->rules->decision('pages', $key);
        if ($rule !== null && ! $rule['open']) {
            return $this->shut($rule['scope'], null, $rule);
        }

        $path[] = $key;
        foreach (array_filter([$page['parent'] ?? null, ...($page['requires'] ?? [])]) as $needed) {
            $state = $this->states[$needed] ?? $this->resolve($needed, $path);
            if (! $state['open'] && $state['reason'] !== 'module') {
                return ['reason' => $needed === ($page['parent'] ?? null) ? 'parent' : 'requires', 'by' => $needed] + $state;
            }
        }
        foreach ($page['requires_any'] ?? [] as $group) {
            $states = array_map(fn ($needed) => $this->states[$needed] ?? $this->resolve($needed, $path), $group);
            $byRule = array_filter($states, fn ($s) => ! $s['open'] && $s['reason'] !== 'module');
            if ($byRule !== [] && array_filter($states, fn ($s) => $s['open']) === []) {
                return ['reason' => 'requires', 'by' => $group[array_key_first($byRule)]] + reset($byRule);
            }
        }

        return self::OPEN;
    }

    private function shut(string $reason, ?string $by = null, ?array $rule = null): array
    {
        return ['open' => false, 'reason' => $reason, 'by' => $by, 'message' => $rule['message'] ?? null, 'until' => $rule['until'] ?? null];
    }
}
