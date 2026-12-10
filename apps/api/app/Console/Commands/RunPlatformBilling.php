<?php

namespace App\Console\Commands;

use App\Domain\Platform\Billing\TenantPlanService;
use Illuminate\Console\Command;

/** ADR-012 §5: issue due platform invoices and mark overdue tenants past due. Runs daily. */
class RunPlatformBilling extends Command
{
    protected $signature = 'lms:platform-billing';

    protected $description = 'Issue due platform invoices and refresh tenant plan status (ADR-012)';

    public function handle(TenantPlanService $plans): int
    {
        $result = $plans->runDaily();
        $this->info("Invoices issued: {$result['issued']}; tenants past due: {$result['past_due']}");

        return self::SUCCESS;
    }
}
