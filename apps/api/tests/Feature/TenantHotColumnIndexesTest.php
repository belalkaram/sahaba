<?php

namespace Tests\Feature;

use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/**
 * PERF-01: tenant schemas carry the indexes on the hot tenant columns, both when a new tenant is cloned
 * from the template and when an existing tenant is migrated incrementally, and re-running the migration
 * on a schema that already has some of them neither fails nor builds duplicates.
 */
class TenantHotColumnIndexesTest extends TestCase
{
    use RefreshDatabase;

    private const MIGRATION = 'database/migrations/tenant/2026_12_10_000001_add_hot_tenant_column_indexes.php';

    /** index name => [table, column list as pg_indexes prints it] */
    private const EXPECTED = [
        'students_user_id_index' => ['students', 'user_id'],
        'staff_user_id_index' => ['staff', 'user_id'],
        'parents_user_id_index' => ['parents', 'user_id'],
        'student_parent_parent_id_index' => ['student_parent', 'parent_id'],
        'attendance_records_student_id_index' => ['attendance_records', 'student_id'],
        'class_students_student_id_index' => ['class_students', 'student_id'],
        'sessions_class_id_starts_at_index' => ['sessions', 'class_id, starts_at'],
        'course_modules_course_id_index' => ['course_modules', 'course_id'],
        'lessons_course_id_index' => ['lessons', 'course_id'],
        'lessons_module_id_index' => ['lessons', 'module_id'],
        'lesson_materials_lesson_id_index' => ['lesson_materials', 'lesson_id'],
        'media_assets_lesson_id_index' => ['media_assets', 'lesson_id'],
        'payment_requests_student_id_index' => ['payment_requests', 'student_id'],
        'payment_requests_package_id_index' => ['payment_requests', 'package_id'],
        'subscriptions_student_id_index' => ['subscriptions', 'student_id'],
        'entitlements_student_id_entitlement_key_index' => ['entitlements', 'student_id, entitlement_key'],
        'access_credentials_student_id_index' => ['access_credentials', 'student_id'],
        'grades_student_id_index' => ['grades', 'student_id'],
        'grades_gradable_type_gradable_id_index' => ['grades', 'gradable_type, gradable_id'],
        'questions_exam_id_index' => ['questions', 'exam_id'],
        'exam_attempts_student_id_index' => ['exam_attempts', 'student_id'],
        'assignment_submissions_student_id_index' => ['assignment_submissions', 'student_id'],
        'meetings_course_id_index' => ['meetings', 'course_id'],
        'meetings_session_id_index' => ['meetings', 'session_id'],
    ];

    private string $schema;

    public function test_tenant_cloned_from_the_template_has_every_hot_column_index(): void
    {
        $this->makeTenantSchema(fromTemplate: true);

        foreach (self::EXPECTED as [$table, $columns]) {
            $this->assertSame(1, $this->indexesLeadingWith($table, $columns), "{$table} ({$columns}) is not indexed exactly once");
        }
    }

    public function test_rerun_on_a_cloned_tenant_adds_no_duplicate_index(): void
    {
        $this->makeTenantSchema(fromTemplate: true);
        $before = $this->indexCount();

        $this->migration()->up();

        $this->assertSame($before, $this->indexCount());
    }

    public function test_existing_tenant_migrated_incrementally_gets_the_named_indexes_and_rerun_is_safe(): void
    {
        $this->makeTenantSchema(fromTemplate: false);
        $this->assertNamedIndexes(array_keys(self::EXPECTED));

        $migration = $this->migration();
        $migration->down();
        $this->assertNamedIndexes([]);

        // A tenant that already has one of the indexes under another name.
        DB::connection('tenant')->statement('CREATE INDEX "students_user_id_idx" ON "students" ("user_id")');

        $migration->up();
        $migration->up();

        $this->assertNamedIndexes(array_values(array_diff(array_keys(self::EXPECTED), ['students_user_id_index'])));
        $this->assertSame(1, $this->indexesLeadingWith('students', 'user_id'));
    }

    private function makeTenantSchema(bool $fromTemplate): void
    {
        config(['database.tenant_template' => $fromTemplate]);

        $slug = 'perfidx-'.strtolower(Str::random(6));
        $tenant = Tenant::create(['name' => 'Index School', 'slug' => $slug, 'status' => 'active']);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => 'tenant_'.$slug, 'status' => 'ready']);

        $db = app(TenantDatabaseManager::class);
        $db->migrateTenant($tenant);
        $db->configureConnection($tenant);
        $this->schema = $db->getSchemaName($tenant);
    }

    /** @param  list<string>  $expected */
    private function assertNamedIndexes(array $expected): void
    {
        $rows = DB::connection('tenant')->select(
            'select indexname, tablename, indexdef from pg_indexes where schemaname = ? and indexname = any(?::text[])',
            [$this->schema, '{'.implode(',', array_keys(self::EXPECTED)).'}']
        );
        $found = collect($rows)->keyBy('indexname');

        $this->assertEqualsCanonicalizing($expected, $found->keys()->all());
        foreach ($expected as $name) {
            [$table, $columns] = self::EXPECTED[$name];
            $this->assertSame($table, $found[$name]->tablename, "{$name} is on the wrong table");
            $this->assertStringEndsWith("({$columns})", $found[$name]->indexdef, "{$name} has the wrong columns");
        }
    }

    /** Number of indexes on the table whose leading columns are exactly these (comma-separated). */
    private function indexesLeadingWith(string $table, string $columns): int
    {
        $wanted = explode(', ', $columns);

        return (int) DB::connection('tenant')->selectOne(
            'select count(*) as c
               from pg_index i
               join pg_class t on t.oid = i.indrelid
               join pg_namespace n on n.oid = t.relnamespace
              where n.nspname = ? and t.relname = ?
                and array(
                      select a.attname::text
                        from unnest(i.indkey) with ordinality as k(attnum, ord)
                        join pg_attribute a on a.attrelid = t.oid and a.attnum = k.attnum
                       where k.ord <= ?
                       order by k.ord
                    ) = ?::text[]',
            [$this->schema, $table, count($wanted), '{'.implode(',', $wanted).'}']
        )->c;
    }

    private function indexCount(): int
    {
        return (int) DB::connection('tenant')->selectOne('select count(*) as c from pg_indexes where schemaname = ?', [$this->schema])->c;
    }

    private function migration(): Migration
    {
        return require base_path(self::MIGRATION);
    }
}
