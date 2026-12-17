<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Database\Connection;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use PDO;
use Tests\TestCase;
use Throwable;

/**
 * PERF-09: with DB_PERSISTENT=true one physical Postgres session serves request after request in a php-fpm worker
 * (and survives DB::purge()/reconnect). These tests reuse one session the way two consecutive requests would —
 * tenant A, then tenant B — and prove nothing of A's session state reaches B.
 */
class PersistentConnectionIsolationTest extends TestCase
{
    use RefreshDatabase;

    private TenantDatabaseManager $manager;

    protected function setUp(): void
    {
        parent::setUp();
        $this->manager = app(TenantDatabaseManager::class);

        // Persistent tenant connection with a pool key of its own, so this test starts from a fresh session.
        config([
            'database.connections.tenant.options' => [PDO::ATTR_PERSISTENT => true],
            'database.connections.tenant.application_name' => 'lms-tenant-perf09-'.uniqid(),
        ]);
        DB::purge('tenant');
    }

    public function test_tenant_b_gets_its_own_schema_after_tenant_a_left_an_aborted_transaction_locks_and_settings(): void
    {
        [$tenantA, $tenantB] = [$this->tenantWithMarker('a'), $this->tenantWithMarker('b')];

        // "Request 1" (tenant A) dies mid-transaction: aborted transaction, session setting, session advisory lock.
        // Its PDO object stays alive, so PHP does not get the chance to roll back on free.
        $this->manager->configureConnection($tenantA);
        $pidA = $this->pid();
        $leaked = DB::connection('tenant')->getPdo();
        $leaked->exec("SET statement_timeout = '4321ms'");
        $leaked->exec('select pg_advisory_lock(990901)');
        $leaked->exec('BEGIN');
        try {
            $leaked->exec('select * from table_that_does_not_exist');
        } catch (Throwable) {
            // The transaction is now aborted.
        }

        // "Request 2" (tenant B) reuses the same physical session.
        $this->manager->configureConnection($tenantB);
        $tenant = DB::connection('tenant');

        $this->assertSame($pidA, $this->pid(), 'the persistent session must be reused, or this test proves nothing');
        $this->assertFalse($tenant->getPdo()->inTransaction());
        $this->assertSame($this->manager->getSchemaName($tenantB), $tenant->selectOne('select current_schema() s')->s);
        $this->assertSame('b', $tenant->table('perf09_marker')->value('owner'));
        $this->assertSame('0', $tenant->selectOne('show statement_timeout')->statement_timeout);
        $this->assertSame(0, (int) $tenant->selectOne(
            "select count(*) n from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()"
        )->n);
    }

    public function test_an_uncommitted_write_of_tenant_a_is_rolled_back_not_inherited_by_tenant_b(): void
    {
        [$tenantA, $tenantB] = [$this->tenantWithMarker('a'), $this->tenantWithMarker('b')];

        $this->manager->configureConnection($tenantA);
        $leaked = DB::connection('tenant')->getPdo();
        $leaked->exec('BEGIN');
        $leaked->exec("insert into perf09_marker (owner) values ('a-uncommitted')");

        // Without the reset, B would run inside A's open transaction (and a later COMMIT would publish A's write).
        $this->manager->configureConnection($tenantB);
        $this->assertFalse(DB::connection('tenant')->getPdo()->inTransaction());
        DB::connection('tenant')->table('perf09_marker')->insert(['owner' => 'b-2']);

        $this->manager->configureConnection($tenantA);
        $this->assertSame(['a'], DB::connection('tenant')->table('perf09_marker')->orderBy('owner')->pluck('owner')->all());
        $this->manager->configureConnection($tenantB);
        $this->assertSame(['b', 'b-2'], DB::connection('tenant')->table('perf09_marker')->orderBy('owner')->pluck('owner')->all());
    }

    public function test_control_connection_never_shares_the_tenant_session_and_always_returns_to_public(): void
    {
        $tenantA = $this->tenantWithMarker('a');
        // Same DSN as the real control connection (application_name "<app>-control"), made persistent.
        config(['database.connections.control_probe' => array_merge(
            config('database.connections.pgsql'),
            ['options' => [PDO::ATTR_PERSISTENT => true]],
        )]);

        $this->manager->configureConnection($tenantA);
        $control = DB::connection('control_probe');
        $this->assertNotSame($this->pid(), $this->pid('control_probe'), 'control and tenant must use different sessions');

        // A poisoned control session (search_path pointing at a tenant schema) is corrected on the next connect.
        $controlPid = $this->pid('control_probe');
        $control->getPdo()->exec('SET search_path TO "'.$this->manager->getSchemaName($tenantA).'"');
        DB::purge('control_probe');

        $this->assertSame($controlPid, $this->pid('control_probe'));
        $this->assertSame('public', DB::connection('control_probe')->selectOne('select current_schema() s')->s);
        DB::purge('control_probe');
    }

    public function test_a_pooled_session_closed_by_the_server_is_replaced_on_the_next_connect(): void
    {
        $tenantA = $this->tenantWithMarker('a');

        $this->manager->configureConnection($tenantA);
        $stalePid = $this->pid();
        DB::connection()->select('select pg_terminate_backend(?)', [$stalePid]);

        $this->manager->configureConnection($tenantA);

        $this->assertNotSame($stalePid, $this->pid());
        $this->assertSame('a', DB::connection('tenant')->table('perf09_marker')->value('owner'));
    }

    public function test_both_connections_always_set_an_explicit_search_path(): void
    {
        // The connector applies search_path on every (re)connect only when it is configured.
        $this->assertSame('public', config('database.connections.pgsql.search_path'));
        $this->assertNotEmpty(config('database.connections.tenant.search_path'));
    }

    public function test_config_check_warns_when_persistent_connections_point_at_a_pooler(): void
    {
        // Config only: the command never connects (and must never print the password).
        config(['database.connections.tenant.url' => 'postgresql://u:secret@ep-x-pooler.region.example.test/db']);

        $this->artisan('lms:config:check')
            ->expectsOutputToContain('[WARN] DB_PERSISTENT=true on tenant connection: ep-x-pooler.region.example.test')
            ->doesntExpectOutputToContain('secret')
            ->run();

        // tearDown uses the tenant connection to drop test schemas.
        config(['database.connections.tenant.url' => null]);
        DB::purge('tenant');
    }

    public function test_config_check_is_silent_about_persistence_when_it_is_off(): void
    {
        config(['database.connections.tenant.options' => []]);

        $this->artisan('lms:config:check')
            ->expectsOutputToContain('Tenant database driver')
            ->doesntExpectOutputToContain('DB_PERSISTENT');
    }

    /** A tenant whose schema holds one marker row naming its owner. */
    private function tenantWithMarker(string $owner): Tenant
    {
        $id = 'perf09_'.$owner.'_'.uniqid();
        $tenant = Tenant::create(['name' => "PERF-09 {$owner}", 'slug' => str_replace('_', '-', $id), 'type' => 'individual_teacher', 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => $id, 'status' => 'ready']);

        $this->manager->ensureStorage($tenant);
        $tenant->load('databaseConfig');
        $db = DB::connection('tenant');
        $db->statement('create table perf09_marker (owner text not null)');
        $db->table('perf09_marker')->insert(['owner' => $owner]);

        return $tenant;
    }

    private function pid(string $connection = 'tenant'): int
    {
        /** @var Connection $db */
        $db = DB::connection($connection);

        return (int) $db->selectOne('select pg_backend_pid() p')->p;
    }
}
