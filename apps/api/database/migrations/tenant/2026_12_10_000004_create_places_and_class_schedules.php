<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * SEG-10 (P5 / OD-30): places & external centers on branches, room_type on classrooms,
     * recurring class_schedules, and schedule_id linkage on sessions (idempotent generation).
     */
    public function up(): void
    {
        Schema::connection('tenant')->table('branches', function (Blueprint $table) {
            if (! Schema::connection('tenant')->hasColumn('branches', 'ownership')) {
                $table->string('ownership', 30)->default('owned'); // owned | rented | external_center
            }
            if (! Schema::connection('tenant')->hasColumn('branches', 'host_name')) {
                $table->string('host_name')->nullable();
            }
            if (! Schema::connection('tenant')->hasColumn('branches', 'address')) {
                $table->string('address', 500)->nullable();
            }
            if (! Schema::connection('tenant')->hasColumn('branches', 'city')) {
                $table->string('city', 100)->nullable();
            }
            if (! Schema::connection('tenant')->hasColumn('branches', 'map_url')) {
                $table->string('map_url', 500)->nullable();
            }
            if (! Schema::connection('tenant')->hasColumn('branches', 'contact_phone')) {
                $table->string('contact_phone', 40)->nullable();
            }
        });

        Schema::connection('tenant')->table('classrooms', function (Blueprint $table) {
            if (! Schema::connection('tenant')->hasColumn('classrooms', 'room_type')) {
                $table->string('room_type', 50)->default('classroom');
            }
        });

        Schema::connection('tenant')->create('class_schedules', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('class_id')->constrained('classes')->cascadeOnDelete();
            $table->foreignUuid('classroom_id')->nullable()->constrained('classrooms')->nullOnDelete();
            $table->unsignedTinyInteger('day_of_week'); // 0 = Sunday .. 6 = Saturday
            $table->string('start_time', 5); // HH:MM
            $table->string('end_time', 5); // HH:MM
            $table->date('effective_from');
            $table->date('effective_until')->nullable();
            $table->string('title')->nullable();
            $table->string('attendance_mode', 20)->default('both');
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['day_of_week', 'is_active']);
            $table->index('class_id');
            $table->index('classroom_id');
        });

        Schema::connection('tenant')->table('sessions', function (Blueprint $table) {
            if (! Schema::connection('tenant')->hasColumn('sessions', 'schedule_id')) {
                $table->foreignUuid('schedule_id')->nullable()->constrained('class_schedules')->nullOnDelete();
                $table->unique(['schedule_id', 'starts_at'], 'sessions_schedule_starts_unique');
            }
        });
    }

    public function down(): void
    {
        Schema::connection('tenant')->table('sessions', function (Blueprint $table) {
            if (Schema::connection('tenant')->hasColumn('sessions', 'schedule_id')) {
                $table->dropUnique('sessions_schedule_starts_unique');
                $table->dropConstrainedForeignId('schedule_id');
            }
        });

        Schema::connection('tenant')->dropIfExists('class_schedules');

        Schema::connection('tenant')->table('classrooms', function (Blueprint $table) {
            if (Schema::connection('tenant')->hasColumn('classrooms', 'room_type')) {
                $table->dropColumn('room_type');
            }
        });

        Schema::connection('tenant')->table('branches', function (Blueprint $table) {
            foreach (['ownership', 'host_name', 'address', 'city', 'map_url', 'contact_phone'] as $col) {
                if (Schema::connection('tenant')->hasColumn('branches', $col)) {
                    $table->dropColumn($col);
                }
            }
        });
    }
};
