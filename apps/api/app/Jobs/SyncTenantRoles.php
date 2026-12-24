<?php

namespace App\Jobs;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;

/** DAC-6: brings one tenant's built-in roles in line after the super admin changed a role template. */
class SyncTenantRoles implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 3;

    public int $backoff = 30;

    public function __construct(public readonly string $tenantId) {}

    public function handle(TenantRunner $runner, RoleSynchronizer $roles): void
    {
        $tenant = Tenant::find($this->tenantId);
        if ($tenant) {
            $runner->run($tenant, fn () => $roles->sync(config("tenant_profiles.types.{$tenant->type}.roles"), $tenant->type));
        }
    }
}
