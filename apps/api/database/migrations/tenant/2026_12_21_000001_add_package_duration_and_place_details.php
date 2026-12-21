<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Additive only: a package duration chosen by the academy, and the details of branches and rooms. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::connection('tenant')->table('packages', function (Blueprint $table) {
            // Used when billing_cycle = 'custom': N months + N days from the start of the subscription.
            $table->unsignedSmallInteger('duration_months')->nullable();
            $table->unsignedSmallInteger('duration_days')->nullable();
        });

        Schema::connection('tenant')->table('branches', function (Blueprint $table) {
            $table->string('manager_name')->nullable();
            $table->string('email')->nullable();
            $table->string('working_hours')->nullable();
            $table->text('notes')->nullable();
        });

        Schema::connection('tenant')->table('classrooms', function (Blueprint $table) {
            $table->string('code', 50)->nullable();
            $table->string('floor', 50)->nullable();
            $table->json('equipment')->nullable();
            $table->text('notes')->nullable();
        });
    }

    public function down(): void
    {
        Schema::connection('tenant')->table('packages', fn (Blueprint $table) => $table->dropColumn(['duration_months', 'duration_days']));
        Schema::connection('tenant')->table('branches', fn (Blueprint $table) => $table->dropColumn(['manager_name', 'email', 'working_hours', 'notes']));
        Schema::connection('tenant')->table('classrooms', fn (Blueprint $table) => $table->dropColumn(['code', 'floor', 'equipment', 'notes']));
    }
};
