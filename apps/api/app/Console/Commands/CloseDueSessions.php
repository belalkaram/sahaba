<?php

namespace App\Console\Commands;

use App\Domain\Attendance\Services\DueSessionCloser;
use App\Models\Tenant;
use App\Tenancy\TenantRunner;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Log;
use Throwable;

/** Completes the class sessions whose time is over and marks who did not come. */
class CloseDueSessions extends Command
{
    protected $signature = 'lms:sessions:close-due';

    protected $description = 'Complete class sessions past their end and grace period, and mark the missing students absent';

    public function handle(TenantRunner $runner, DueSessionCloser $closer): int
    {
        $closed = 0;
        foreach (Tenant::where('status', 'active')->cursor() as $tenant) {
            if (! $tenant->hasFeature('offline')) {
                continue;
            }
            try {
                $closed += $runner->run($tenant, fn () => $closer->run());
            } catch (Throwable $e) {
                // One broken academy must not stop the others.
                Log::warning('Closing due sessions failed for tenant', ['tenant_id' => $tenant->id, 'error' => $e->getMessage()]);
            }
        }
        $this->info("Closed {$closed} session(s).");

        return self::SUCCESS;
    }
}
