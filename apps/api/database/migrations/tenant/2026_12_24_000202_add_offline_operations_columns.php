<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Offline operations: a class belongs to a subject and has a limit, a session can be moved or reopened, a student can
 * make up a missed session in another class, a live can be ended, and a cash payment cannot be recorded twice.
 */
return new class extends Migration
{
    public function up(): void
    {
        $schema = Schema::connection('tenant');

        $schema->table('classes', function (Blueprint $table) use ($schema) {
            if (! $schema->hasColumn('classes', 'course_id')) {
                $table->foreignUuid('course_id')->nullable()->constrained('courses')->nullOnDelete();
                $table->index('course_id');
            }
            if (! $schema->hasColumn('classes', 'capacity')) {
                $table->unsignedInteger('capacity')->nullable();
            }
        });

        $schema->table('sessions', function (Blueprint $table) use ($schema) {
            if (! $schema->hasColumn('sessions', 'reopened_until')) {
                $table->timestamp('reopened_until')->nullable();
            }
            // The weekly slot a moved session came from, so generating again does not fill that slot a second time.
            if (! $schema->hasColumn('sessions', 'schedule_slot_at')) {
                $table->timestamp('schedule_slot_at')->nullable();
            }
        });
        // Read every few minutes by lms:sessions:close-due.
        DB::connection('tenant')->statement('CREATE INDEX IF NOT EXISTS "sessions_status_starts_at_index" ON "sessions" ("status", "starts_at")');

        $schema->table('attendance_records', function (Blueprint $table) use ($schema) {
            if (! $schema->hasColumn('attendance_records', 'is_makeup')) {
                $table->boolean('is_makeup')->default(false);
                $table->foreignUuid('makeup_for_session_id')->nullable()->constrained('sessions')->nullOnDelete();
                // One missed session is made up once; also serves the foreign key.
                $table->unique(['makeup_for_session_id', 'student_id'], 'attendance_records_makeup_unique');
            }
        });

        if (! $schema->hasColumn('meetings', 'ended_at')) {
            $schema->table('meetings', fn (Blueprint $table) => $table->timestamp('ended_at')->nullable());
        }

        if (! $schema->hasColumn('payment_requests', 'idempotency_key')) {
            $schema->table('payment_requests', fn (Blueprint $table) => $table->string('idempotency_key', 100)->nullable()->unique());
        }

        // A class gets its subject only when there is no doubt: its teacher teaches exactly one.
        DB::connection('tenant')->statement('update classes c set course_id = one.course_id
            from (select teacher_staff_id, (array_agg(id))[1] as course_id from courses
                   where teacher_staff_id is not null group by teacher_staff_id having count(*) = 1) one
            where c.course_id is null and c.teacher_staff_id = one.teacher_staff_id');
    }

    public function down(): void
    {
        $schema = Schema::connection('tenant');

        $schema->table('payment_requests', fn (Blueprint $table) => $table->dropColumn('idempotency_key'));
        $schema->table('meetings', fn (Blueprint $table) => $table->dropColumn('ended_at'));
        // Dropping a column drops its keys and indexes; their names differ in schemas cloned from the template.
        $schema->table('attendance_records', fn (Blueprint $table) => $table->dropColumn(['makeup_for_session_id', 'is_makeup']));
        DB::connection('tenant')->statement('DROP INDEX IF EXISTS "sessions_status_starts_at_index"');
        $schema->table('sessions', fn (Blueprint $table) => $table->dropColumn(['reopened_until', 'schedule_slot_at']));
        $schema->table('classes', fn (Blueprint $table) => $table->dropColumn(['course_id', 'capacity']));
    }
};
