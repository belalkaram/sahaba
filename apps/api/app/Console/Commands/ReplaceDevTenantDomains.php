<?php

namespace App\Console\Commands;

use App\Models\TenantDomain;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantSubdomain;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Rewrites tenant domains that were stored with a development host (`<slug>.localhost`, `127.0.0.1`)
 * to the configured base (`<slug>.<platform.tenant_subdomain_base>`). Needed once on a database that
 * was filled before TENANT_SUBDOMAIN_BASE / WEB_APP_URL existed. Dry run by default.
 */
class ReplaceDevTenantDomains extends Command
{
    protected $signature = 'lms:tenants:replace-dev-domains {--apply : Write the changes (default is a dry run)}';

    protected $description = 'Replace tenant domains stored as <slug>.localhost with <slug>.<platform subdomain base>';

    public function handle(): int
    {
        $base = TenantSubdomain::base();
        if ($base === 'localhost') {
            $this->error('The subdomain base is still "localhost". Set WEB_APP_URL (or TENANT_SUBDOMAIN_BASE) first.');

            return self::FAILURE;
        }

        $rows = TenantDomain::with('tenant')
            ->where(fn ($q) => $q->where('domain', 'like', '%.localhost')
                ->orWhere('domain', 'like', '%localhost:%')
                ->orWhere('domain', 'like', '127.0.0.1%'))
            ->get();

        if ($rows->isEmpty()) {
            $this->info('No development domains found. Nothing to do.');

            return self::SUCCESS;
        }

        $apply = (bool) $this->option('apply');
        $changed = 0;

        foreach ($rows as $row) {
            if (! $row->tenant) {
                $this->warn("  {$row->domain}: tenant missing - skipped");

                continue;
            }

            $target = TenantSubdomain::for($row->tenant->slug);
            $taken = TenantDomain::where('domain', $target)->where('id', '!=', $row->id)->exists();

            if ($taken) {
                $this->line("  {$row->domain} -> remove (already registered as {$target})");
            } else {
                $this->line("  {$row->domain} -> {$target}");
            }

            if (! $apply) {
                continue;
            }

            DB::transaction(function () use ($row, $target, $taken) {
                $old = $row->domain;
                if ($taken) {
                    $row->delete();
                } else {
                    $row->update(['domain' => $target]);
                }
                AuditLogger::log(
                    'platform.tenant_domain.replace_dev_host',
                    $row->tenant_id,
                    'tenant_domain',
                    (string) $row->id,
                    ['from' => $old, 'to' => $taken ? null : $target],
                    'system',
                );
            });
            $changed++;
        }

        $apply
            ? $this->info("Updated {$changed} domain(s).")
            : $this->comment('Dry run. Re-run with --apply to write these changes.');

        return self::SUCCESS;
    }
}
