<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\TenantDomain;
use App\Tenancy\TenantSubdomain;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Config;
use Tests\TestCase;

/** Production must never keep (or create) `<slug>.localhost` tenant domains. */
class TenantDevDomainCleanupTest extends TestCase
{
    use RefreshDatabase;

    private function tenant(string $slug): Tenant
    {
        return Tenant::forceCreate(['name' => $slug, 'slug' => $slug, 'type' => 'school', 'status' => 'active']);
    }

    public function test_subdomain_uses_configured_base(): void
    {
        Config::set('platform.tenant_subdomain_base', 'sahabaplatform.com');

        $this->assertSame('alnoor.sahabaplatform.com', TenantSubdomain::for('alnoor'));
    }

    public function test_dry_run_changes_nothing_and_apply_rewrites_localhost_domains(): void
    {
        Config::set('platform.tenant_subdomain_base', 'sahabaplatform.com');
        $tenant = $this->tenant('alnoor');
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => 'alnoor.localhost', 'type' => 'subdomain', 'active' => true]);
        TenantDomain::create(['tenant_id' => $tenant->id, 'domain' => 'alnoor.edu.sa', 'type' => 'custom', 'active' => true]);

        $this->artisan('lms:tenants:replace-dev-domains')->assertSuccessful();
        $this->assertDatabaseHas('tenant_domains', ['domain' => 'alnoor.localhost']);

        $this->artisan('lms:tenants:replace-dev-domains', ['--apply' => true])->assertSuccessful();
        $this->assertDatabaseMissing('tenant_domains', ['domain' => 'alnoor.localhost']);
        $this->assertDatabaseHas('tenant_domains', ['tenant_id' => $tenant->id, 'domain' => 'alnoor.sahabaplatform.com']);
        $this->assertDatabaseHas('tenant_domains', ['domain' => 'alnoor.edu.sa']);
        $this->assertDatabaseHas('audit_logs', ['action' => 'platform.tenant_domain.replace_dev_host']);
    }

    public function test_refuses_to_run_while_base_is_localhost(): void
    {
        Config::set('platform.tenant_subdomain_base', 'localhost');

        $this->artisan('lms:tenants:replace-dev-domains', ['--apply' => true])->assertFailed();
    }

    public function test_config_check_fails_on_localhost_and_sqlite_and_passes_on_real_hosts(): void
    {
        // The test suite itself runs on SQLite and localhost, so the check must fail here.
        $this->artisan('lms:config:check')->assertFailed();

        Config::set('app.url', 'https://api.sahabaplatform.com');
        Config::set('services.google.connect_return_url', 'https://sahabaplatform.com/admin/integrations');
        Config::set('services.google.redirect_uri', 'https://api.sahabaplatform.com/api/v1/integrations/google/callback');
        Config::set('platform.tenant_subdomain_base', 'sahabaplatform.com');
        $default = config('database.default');
        $tenantDriver = config('database.connections.tenant.driver');
        Config::set('database.default', 'pgsql');
        Config::set('database.connections.tenant.driver', 'pgsql');

        try {
            $this->artisan('lms:config:check')->assertSuccessful();
        } finally {
            // Teardown cleans tenant stores through these connections: give them back their test drivers.
            Config::set('database.default', $default);
            Config::set('database.connections.tenant.driver', $tenantDriver);
        }
    }
}
