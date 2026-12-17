<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * PERF-01: PostgreSQL does not index foreign-key columns, and the tenant tables use
 * foreignUuid()->constrained(). These are the columns that hot paths filter, join or sort on and that no
 * existing index covers (no index whose leading column matches). Columns already covered are left out,
 * for example enrollments.student_id (unique student_id, course_id), user_roles.user_id (primary key),
 * notifications (notifiable_type, notifiable_id) and video_events (student_id, lesson_id).
 *
 * Idempotent: an index is skipped when the table already has one with the same leading columns (any name),
 * and CREATE INDEX IF NOT EXISTS guards the name. down() drops the indexes by the names created here.
 * Laravel runs each PostgreSQL migration in a transaction, so CONCURRENTLY is not possible;
 * the tenant tables are still small, so the short lock of a plain CREATE INDEX is acceptable.
 */
return new class extends Migration
{
    /** @var array<string, array<string, list<string>>> table => [index name => columns] */
    private const INDEXES = [
        // Profile lookups from the authenticated user, on most requests.
        'students' => ['students_user_id_index' => ['user_id']],
        'staff' => ['staff_user_id_index' => ['user_id']],
        'parents' => ['parents_user_id_index' => ['user_id']],
        // The primary key (student_id, parent_id) cannot serve parent -> children.
        'student_parent' => ['student_parent_parent_id_index' => ['parent_id']],
        // Unique (session_id, student_id) / (class_id, student_id) cannot serve a lookup by student.
        'attendance_records' => ['attendance_records_student_id_index' => ['student_id']],
        'class_students' => ['class_students_student_id_index' => ['student_id']],
        // A class's sessions, newest first.
        'sessions' => ['sessions_class_id_starts_at_index' => ['class_id', 'starts_at']],
        'course_modules' => ['course_modules_course_id_index' => ['course_id']],
        'lessons' => [
            'lessons_course_id_index' => ['course_id'],
            'lessons_module_id_index' => ['module_id'],
        ],
        'lesson_materials' => ['lesson_materials_lesson_id_index' => ['lesson_id']],
        'media_assets' => ['media_assets_lesson_id_index' => ['lesson_id']],
        'payment_requests' => [
            'payment_requests_student_id_index' => ['student_id'],
            'payment_requests_package_id_index' => ['package_id'],
        ],
        'subscriptions' => ['subscriptions_student_id_index' => ['student_id']],
        // ContentAccessPolicy: where student_id = ? and entitlement_key in (...).
        'entitlements' => ['entitlements_student_id_entitlement_key_index' => ['student_id', 'entitlement_key']],
        'access_credentials' => ['access_credentials_student_id_index' => ['student_id']],
        'grades' => [
            'grades_student_id_index' => ['student_id'],
            'grades_gradable_type_gradable_id_index' => ['gradable_type', 'gradable_id'],
        ],
        'questions' => ['questions_exam_id_index' => ['exam_id']],
        // Unique (exam_id | assignment_id, student_id, attempt_number) cannot serve a lookup by student.
        'exam_attempts' => ['exam_attempts_student_id_index' => ['student_id']],
        'assignment_submissions' => ['assignment_submissions_student_id_index' => ['student_id']],
        'meetings' => [
            'meetings_course_id_index' => ['course_id'],
            'meetings_session_id_index' => ['session_id'],
        ],
    ];

    public function up(): void
    {
        $db = DB::connection('tenant');

        foreach (self::INDEXES as $table => $indexes) {
            foreach ($indexes as $name => $columns) {
                if ($this->isCovered($table, $columns)) {
                    continue;
                }
                $db->statement(sprintf(
                    'CREATE INDEX IF NOT EXISTS "%s" ON "%s" (%s)',
                    $name,
                    $table,
                    implode(', ', array_map(fn (string $column) => '"'.$column.'"', $columns)),
                ));
            }
        }
    }

    /**
     * True when the table (in the tenant schema on the search path) already has an index whose leading
     * columns are exactly these, under any name. Schemas cloned from the tenant template carry indexes under
     * PostgreSQL's generated names, so a check by name alone would build duplicates there.
     *
     * @param  list<string>  $columns
     */
    private function isCovered(string $table, array $columns): bool
    {
        return DB::connection('tenant')->selectOne(
            'select exists (
                select 1
                  from pg_index i
                  join pg_class t on t.oid = i.indrelid
                 where t.relnamespace = current_schema()::regnamespace
                   and t.relname = ?
                   and array(
                         select a.attname::text
                           from unnest(i.indkey) with ordinality as k(attnum, ord)
                           join pg_attribute a on a.attrelid = t.oid and a.attnum = k.attnum
                          where k.ord <= ?
                          order by k.ord
                       ) = ?::text[]
            ) as covered',
            [$table, count($columns), '{'.implode(',', $columns).'}']
        )->covered;
    }

    public function down(): void
    {
        $db = DB::connection('tenant');

        foreach (self::INDEXES as $indexes) {
            foreach (array_keys($indexes) as $name) {
                $db->statement(sprintf('DROP INDEX IF EXISTS "%s"', $name));
            }
        }
    }
};
