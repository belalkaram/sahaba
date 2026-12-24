<?php

namespace App\Domain\Access;

use App\Models\Tenant;
use App\Models\TenantUser;

/** DAC-3: what the web app needs to draw this person's pages, and the version it compares on every response. */
final class AccessPayload
{
    /** @return array{version: string, closed: array<string, array<string, mixed>>|object, hidden: list<string>, ceiling: list<string>, labels: array|object, order: array|object} */
    public static function for(TenantUser $user, Tenant $tenant): array
    {
        $rules = $tenant->accessRules();
        $portals = AccessRegistry::portalOf((string) $user->type);
        // Nothing stored: closed pages follow from the modules, which the payload already carries.
        $closed = array_map(
            fn (array $s) => array_filter(['reason' => $s['reason'], 'message' => $s['message'], 'until' => $s['until']]),
            $rules->isEmpty() ? [] : array_filter(AccessResolver::for($tenant)->closed($portals), fn (array $s) => $s['reason'] !== 'module' || $s['message'])
        );
        $visible = fn (array $values) => array_filter(
            $values,
            fn ($key) => array_intersect($portals, AccessRegistry::page((string) $key)['portals'] ?? []) !== [],
            ARRAY_FILTER_USE_KEY
        );

        $data = [
            'closed' => $closed,
            'hidden' => $user->hiddenPages(),
            'ceiling' => $user->type === 'staff' ? $rules->closedPermissions() : [],
            'labels' => $visible($rules->labels() + config("tenant_profiles.types.{$tenant->type}.page_labels", [])),
            'order' => $visible($rules->order()),
        ];
        $modules = array_filter(array_keys(config('authorization.modules', [])), fn ($key) => $tenant->hasFeature($key));
        $version = hash('crc32b', json_encode([$data, array_values($modules), $user->getPermissionsWithScope(), $tenant->type]));

        // Maps go out as `{}` when empty; `hidden` and `ceiling` are lists.
        foreach (['closed', 'labels', 'order'] as $map) {
            $data[$map] = $data[$map] === [] ? new \stdClass : $data[$map];
        }

        return ['version' => $version] + $data;
    }
}
