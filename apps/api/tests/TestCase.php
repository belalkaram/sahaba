<?php

namespace Tests;

use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Illuminate\Support\Facades\DB;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    /**
     * Tests run on PostgreSQL only (ADR-011), on a dedicated database that RefreshDatabase empties.
     * Refuse to start before the app boots if that database is not clearly a test database, so a test
     * run can never wipe the development or production data.
     */
    protected function setUp(): void
    {
        $database = (string) ($_ENV['DB_DATABASE'] ?? getenv('DB_DATABASE') ?: '');
        if (! str_contains($database, '_test')) {
            throw new RuntimeException("Refusing to run tests on database '{$database}': its name must contain '_test' (phpunit.xml uses lms_test).");
        }

        parent::setUp();
    }

    /**
     * Tenants are schemas of the disposable test database: drop every tenant schema a test created.
     * The tenant connection is used because it is never wrapped in RefreshDatabase's transaction, so each
     * DROP commits on its own and does not pile up locks (max_locks_per_transaction).
     */
    protected function tearDown(): void
    {
        if ($this->app && app()->environment('testing')) {
            $db = DB::connection('tenant');
            // Every schema except Postgres' own, `public` (control plane) and the reusable tenant template.
            $schemas = $db->select(
                "select nspname from pg_namespace
                  where nspname not in ('public', 'information_schema', ?) and nspname not like 'pg\\_%'",
                [TenantDatabaseManager::TEMPLATE_SCHEMA]
            );
            foreach ($schemas as $row) {
                foreach ($db->select('select tablename from pg_tables where schemaname = ?', [$row->nspname]) as $t) {
                    $db->statement('DROP TABLE IF EXISTS "'.$row->nspname.'"."'.$t->tablename.'" CASCADE');
                }
                $db->statement('DROP SCHEMA IF EXISTS "'.$row->nspname.'" CASCADE');
            }
        }

        parent::tearDown();
    }
}
