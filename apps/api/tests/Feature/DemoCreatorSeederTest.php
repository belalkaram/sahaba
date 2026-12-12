<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\TenantUser;
use App\Tenancy\TenantDatabaseManager;
use Database\Seeders\DemoCreatorSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * OD-20 demo: the content-creator account behind /login/demo.
 */
class DemoCreatorSeederTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();
    }

    protected function tearDown(): void
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_seeds_a_content_creator_tenant_with_its_owner_once(): void
    {
        $this->seed(DemoCreatorSeeder::class);
        $this->seed(DemoCreatorSeeder::class); // idempotent

        $tenant = Tenant::where('slug', DemoCreatorSeeder::SLUG)->firstOrFail();
        $this->assertSame('content_creator', $tenant->type);
        $this->assertSame(1, Tenant::where('slug', DemoCreatorSeeder::SLUG)->count());

        app(TenantDatabaseManager::class)->configureConnection($tenant);
        $owner = TenantUser::where('email', DemoCreatorSeeder::EMAIL)->firstOrFail();
        $this->assertTrue($owner->roles()->where('name', 'owner')->exists());
    }
}
