<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** ORG-1 / ORG-5: when a lesson can be watched, units in order, and the teacher's questions inside a lesson. */
return new class extends Migration
{
    public function up(): void
    {
        $schema = Schema::connection('tenant');

        $schema->table('courses', function (Blueprint $table) {
            // The teacher decides: a unit opens only after the units before it are finished.
            $table->boolean('units_in_order')->default(false);
        });

        $schema->table('lessons', function (Blueprint $table) {
            $table->timestamp('available_from')->nullable();
            $table->timestamp('available_until')->nullable();
        });

        $schema->create('lesson_questions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('lesson_id')->constrained('lessons')->cascadeOnDelete();
            $table->unsignedInteger('at_seconds');
            $table->text('prompt');
            $table->jsonb('options');
            $table->unsignedSmallInteger('correct_option');
            $table->text('explanation')->nullable();
            // Required: the video goes on, and the lesson counts as finished, only after an answer.
            $table->boolean('is_required')->default(false);
            $table->timestamps();
            $table->index(['lesson_id', 'at_seconds']);
        });

        $schema->create('lesson_question_answers', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('question_id')->constrained('lesson_questions')->cascadeOnDelete();
            $table->foreignUuid('student_id')->constrained('students')->cascadeOnDelete();
            $table->unsignedSmallInteger('chosen_option');
            $table->boolean('is_correct');
            $table->timestamp('answered_at');
            $table->timestamps();
            $table->unique(['question_id', 'student_id']);
            $table->index('student_id');
        });
    }

    public function down(): void
    {
        $schema = Schema::connection('tenant');
        $schema->dropIfExists('lesson_question_answers');
        $schema->dropIfExists('lesson_questions');
        $schema->table('lessons', fn (Blueprint $table) => $table->dropColumn(['available_from', 'available_until']));
        $schema->table('courses', fn (Blueprint $table) => $table->dropColumn('units_in_order'));
    }
};
