<?php

namespace App\Console\Commands;

use App\Models\AccessPolicy;
use App\Models\AccessPolicyChange;
use App\Models\Tenant;
use App\Support\Audit\AuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/** DAC-3: server-side way back in when a rule locked people out. Removes the rules of one scope, with an audit record. */
class ResetAccessPolicy extends Command
{
    protected $signature = 'lms:access:reset {--tenant= : Tenant slug} {--type= : Tenant type} {--platform : The whole platform} {--reason=emergency reset from the server}';

    protected $description = 'Remove the access rules of a tenant, a tenant type or the platform (everything opens again)';

    public function handle(): int
    {
        $chosen = array_filter([$this->option('tenant'), $this->option('type'), $this->option('platform')]);
        if (count($chosen) !== 1) {
            $this->error('Choose exactly one of --tenant=<slug>, --type=<type> or --platform.');

            return self::FAILURE;
        }
        $tenant = $this->option('tenant') ? Tenant::where('slug', $this->option('tenant'))->first() : null;
        if ($this->option('tenant') && ! $tenant) {
            $this->error('No such tenant.');

            return self::FAILURE;
        }
        [$scope, $key] = match (true) {
            $tenant !== null => [AccessPolicy::TENANT, $tenant->id],
            (bool) $this->option('type') => [AccessPolicy::TYPE, $this->option('type')],
            default => [AccessPolicy::PLATFORM, '*'],
        };

        $removed = DB::transaction(function () use ($scope, $key) {
            $policy = AccessPolicy::where(['scope' => $scope, 'scope_key' => $key])->lockForUpdate()->first();
            if (! $policy) {
                return false;
            }
            $version = $policy->version + 1;
            // The row stays, emptied: its version keeps growing, so an open console tab cannot overwrite the reset.
            AccessPolicyChange::create(['scope' => $scope, 'scope_key' => $key, 'before' => $policy->rules ?? [], 'after' => [], 'version' => $version,
                'reason' => (string) $this->option('reason'), 'actor_id' => 'console', 'created_at' => now()]);
            $policy->update(['rules' => [], 'version' => $version]);

            return true;
        });
        if (! $removed) {
            $this->info('Nothing to reset.');

            return self::SUCCESS;
        }

        AuditLogger::log(action: 'platform.access.reset', tenantId: $tenant?->id, entityType: 'AccessPolicy', entityId: "{$scope}:{$key}",
            payload: ['reason' => $this->option('reason')], actorType: 'console', actorId: 'console');
        $this->info("Access rules of {$scope} [{$key}] removed.");

        return self::SUCCESS;
    }
}
