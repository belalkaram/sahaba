<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Live attendance (owner decision 2026-12-01): a student counts as attending a live when they take the join
 * link from the platform inside the join window. One row per (meeting, student); later joins bump the counter.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::connection('tenant')->create('meeting_attendances', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('meeting_id')->constrained('meetings')->cascadeOnDelete();
            $table->foreignUuid('student_id')->constrained('students')->cascadeOnDelete();
            $table->timestamp('first_joined_at');
            $table->timestamp('last_joined_at');
            $table->unsignedInteger('join_count')->default(1);
            $table->timestamps();

            $table->unique(['meeting_id', 'student_id']);
        });
    }

    public function down(): void
    {
        Schema::connection('tenant')->dropIfExists('meeting_attendances');
    }
};
