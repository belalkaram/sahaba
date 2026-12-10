<?php

namespace App\Console\Commands;

use App\Domain\Billing\Services\InstalmentService;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Throwable;

/** ADR-012 §7: suspend access for instalments unpaid past their grace period, in every active tenant. */
class EnforceInstalments extends Command
{
    protected $signature = 'lms:instalments:enforce';

    protected $description = 'Suspend access when an instalment is unpaid after its grace period (ADR-012)';

    public function handle(TenantRunner $runner, InstalmentService $instalments): int
    {
        $total = 0;
        foreach (Tenant::where('status', 'active')->get() as $tenant) {
            try {
                $total += $runner->run($tenant, fn () => $instalments->enforce())['suspended'];
            } catch (Throwable $e) {
                // One broken tenant database must not stop the others.
                Log::warning('Instalment enforcement failed for tenant', ['tenant_id' => $tenant->id, 'error' => $e->getMessage()]);
            }
        }
        $this->info("Subscriptions suspended: {$total}");

        return self::SUCCESS;
    }
}
