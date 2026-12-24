<?php

namespace App\Http\Controllers\Api\Platform;

use App\Domain\Access\AccessPolicyException;
use App\Domain\Access\AccessPolicyService;
use App\Domain\Access\AccessRegistry;
use App\Domain\Access\AccessRuleSet;
use App\Domain\Platform\Services\TenantModuleService;
use App\Http\Controllers\Controller;
use App\Models\AccessPolicy;
use App\Models\AccessPolicyChange;
use App\Models\PlatformUser;
use App\Support\ApiResponse;
use Carbon\CarbonImmutable;
use Closure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** DAC-4: /platform/access — what is open, what a change would do, saving it, its history and undoing it. */
class AccessPolicyController extends Controller
{
    public function __construct(private readonly AccessPolicyService $policies) {}

    public function registry(TenantModuleService $modules): JsonResponse
    {
        $pages = AccessRegistry::pages();

        return ApiResponse::success([
            'pages' => array_map(fn (array $page, string $key) => [
                'key' => $key,
                'label' => $page['label'],
                'path' => $page['path'],
                'portals' => $page['portals'],
                'module' => $page['module'],
                'parent' => $page['parent'] ?? null,
                'locked' => $page['locked'],
                'redirect' => isset($page['redirect']),
                'requires' => $page['requires'] ?? [],
                'requires_any' => $page['requires_any'] ?? [],
                'dependents' => AccessRegistry::directDependents($key),
            ], $pages, array_keys($pages)),
            'modules' => $modules->catalog(),
            'permissions' => array_map(fn (array $p, string $name) => ['name' => $name, 'label' => $p['label'], 'module' => $p['module'], 'scopes' => $p['scopes']], config('authorization.permissions'), array_keys(config('authorization.permissions'))),
            'types' => array_map(fn (array $t, string $key) => ['key' => $key, 'label' => $t['label']], config('tenant_profiles.types'), array_keys(config('tenant_profiles.types'))),
            'exceptions' => AccessPolicy::whereRaw("rules::text not in ('[]', '{}')")->get(['scope', 'scope_key', 'version', 'updated_at']),
        ]);
    }

    public function show(Request $request): JsonResponse
    {
        [$scope, $key] = $this->scope($request);

        return ApiResponse::success($this->policies->describe($scope, $key));
    }

    public function preview(Request $request): JsonResponse
    {
        [$scope, $key] = $this->scope($request);

        return $this->answer(fn () => $this->policies->preview($scope, $key, $this->input($request)));
    }

    public function apply(Request $request): JsonResponse
    {
        [$scope, $key] = $this->scope($request);
        $input = $this->input($request);
        $meta = $this->meta($request);

        return $this->answer(fn () => $this->policies->apply($scope, $key, $input, $meta['version'], $meta['reason'], $this->actor($request)));
    }

    public function changes(Request $request): JsonResponse
    {
        [$scope, $key] = $this->scope($request);
        $page = AccessPolicyChange::where(['scope' => $scope, 'scope_key' => $key])->orderByDesc('id')->paginate(20);
        $names = PlatformUser::whereIn('id', collect($page->items())->pluck('actor_id')->filter(fn ($id) => ctype_digit($id)))->pluck('name', 'id');

        return ApiResponse::success([
            'changes' => array_map(fn (AccessPolicyChange $c) => [
                'id' => $c->id,
                'version' => $c->version,
                'reason' => $c->reason,
                'actor' => $names[$c->actor_id] ?? $c->actor_id,
                'reverts_id' => $c->reverts_id,
                'created_at' => $c->created_at->toIso8601String(),
                'differences' => $this->differences($c),
            ], $page->items()),
            'pagination' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }

    public function previewRevert(int $id): JsonResponse
    {
        $change = AccessPolicyChange::findOrFail($id);

        return $this->answer(fn () => $this->policies->preview($change->scope, $change->scope_key, $this->policies->revertInput($change)));
    }

    public function revert(Request $request, int $id): JsonResponse
    {
        $change = AccessPolicyChange::findOrFail($id);
        $meta = $this->meta($request);

        return $this->answer(fn () => $this->policies->apply($change->scope, $change->scope_key, $this->policies->revertInput($change), $meta['version'], $meta['reason'], $this->actor($request)));
    }

    private function answer(Closure $work): JsonResponse
    {
        try {
            return ApiResponse::success($work());
        } catch (AccessPolicyException $e) {
            return ApiResponse::error($e->errorCode, $e->getMessage(), $e->status, $e->details);
        }
    }

    /** @return array{0: string, 1: string} */
    private function scope(Request $request): array
    {
        $scope = $request->validate(['scope' => ['required', Rule::in([AccessPolicy::PLATFORM, AccessPolicy::TYPE, AccessPolicy::TENANT])]])['scope'];

        return [$scope, match ($scope) {
            AccessPolicy::PLATFORM => '*',
            AccessPolicy::TYPE => $request->validate(['scope_key' => ['required', Rule::in(array_keys(config('tenant_profiles.types')))]])['scope_key'],
            AccessPolicy::TENANT => $request->validate(['scope_key' => 'required|uuid'])['scope_key'],
        }];
    }

    /** @return array<string, mixed> */
    private function input(Request $request): array
    {
        $data = $request->validate([
            'changes' => 'sometimes|array|max:300',
            'changes.*.section' => ['required', Rule::in(AccessRuleSet::SECTIONS)],
            'changes.*.key' => 'required|string|max:80',
            'changes.*.state' => 'required|in:open,closed,inherit',
            'changes.*.message' => 'nullable|string|max:300',
            'changes.*.from' => 'nullable|date',
            'changes.*.until' => 'nullable|date',
            'labels' => 'sometimes|array',
            'labels.*' => 'nullable|string|max:60',
            'order' => 'sometimes|array',
            'order.*' => 'nullable|integer|min:0|max:999',
            'copy_from' => 'sometimes|uuid',
        ]);
        if (isset($data['copy_from']) && $request->input('scope') !== AccessPolicy::TENANT) {
            throw ValidationException::withMessages(['copy_from' => ['النسخ يكون من مؤسسة إلى مؤسسة.']]);
        }

        $known = ['pages' => AccessRegistry::pages(), 'modules' => config('authorization.modules'), 'permissions' => config('authorization.permissions')];
        foreach ($data['changes'] ?? [] as $i => $change) {
            if (! isset($known[$change['section']][$change['key']])) {
                throw ValidationException::withMessages(["changes.{$i}.key" => ["غير معروف: {$change['key']}"]]);
            }
            foreach (['from', 'until'] as $field) {
                $data['changes'][$i][$field] = isset($change[$field]) ? CarbonImmutable::parse($change[$field])->utc()->toIso8601String() : null;
            }
            if (isset($change['from'], $change['until']) && $data['changes'][$i]['until'] <= $data['changes'][$i]['from']) {
                throw ValidationException::withMessages(["changes.{$i}.until" => ['موعد الانتهاء لازم يكون بعد موعد البداية.']]);
            }
        }
        foreach (['labels', 'order'] as $field) {
            if ($unknown = array_diff(array_keys($data[$field] ?? []), array_keys($known['pages']))) {
                throw ValidationException::withMessages([$field => ['صفحات غير معروفة: '.implode('، ', $unknown)]]);
            }
        }

        return $data;
    }

    /** @return array{version: int, reason: string} */
    private function meta(Request $request): array
    {
        return $request->validate(['version' => 'required|integer|min:0', 'reason' => 'required|string|min:5|max:500']);
    }

    private function actor(Request $request): string
    {
        return (string) $request->attributes->get('platform_actor_id');
    }

    /** @return list<array{section: string, key: string, label: string, before: mixed, after: mixed}> */
    private function differences(AccessPolicyChange $change): array
    {
        $rows = [];
        foreach (array_unique([...array_keys($change->before), ...array_keys($change->after)]) as $section) {
            foreach (array_unique([...array_keys($change->before[$section] ?? []), ...array_keys($change->after[$section] ?? [])]) as $key) {
                $was = $change->before[$section][$key] ?? null;
                $now = $change->after[$section][$key] ?? null;
                if ($was != $now) {
                    $rows[] = ['section' => $section, 'key' => $key, 'before' => $was, 'after' => $now, 'label' => match ($section) {
                        'modules', 'tenant_modules' => config("authorization.modules.{$key}.label", $key),
                        'permissions' => config('authorization.permissions')[$key]['label'] ?? $key,
                        default => AccessRegistry::page($key)['label'] ?? $key,
                    }];
                }
            }
        }

        return $rows;
    }
}
