<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * ADR-012 §7 / AUD-10 (SEG-7): instalments defined by the teacher per package.
 *
 * - package_instalment_plans: how many parts (2–12, monthly) and the grace days after a due date.
 * - instalments: the learner's schedule, created when the first part is approved. A part unpaid after
 *   due date + grace suspends the subscription's entitlements until it is paid (owner decision 2026-12-10).
 * - payment_requests.instalment_id / instalment_sequence: which part a payment pays.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::connection('tenant')->create('package_instalment_plans', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('package_id')->unique()->constrained('packages')->cascadeOnDelete();
            $table->unsignedTinyInteger('instalment_count');
            $table->unsignedSmallInteger('grace_days')->default(7);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::connection('tenant')->create('instalments', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('student_id')->constrained('students')->cascadeOnDelete();
            $table->foreignUuid('package_id')->constrained('packages')->cascadeOnDelete();
            $table->foreignUuid('subscription_id')->constrained('subscriptions')->cascadeOnDelete();
            $table->unsignedTinyInteger('sequence');
            $table->unsignedTinyInteger('total');
            $table->decimal('amount', 10, 2);
            $table->string('currency', 10)->default('SAR');
            $table->date('due_at');
            $table->unsignedSmallInteger('grace_days');
            $table->string('status', 16)->default('pending'); // pending | paid
            $table->timestamp('paid_at')->nullable();
            $table->timestamps();

            $table->unique(['subscription_id', 'sequence']);
            $table->index(['status', 'due_at']);
        });

        Schema::connection('tenant')->table('payment_requests', function (Blueprint $table) {
            $table->foreignUuid('instalment_id')->nullable()->constrained('instalments')->nullOnDelete();
            $table->unsignedTinyInteger('instalment_sequence')->nullable();
        });
    }

    public function down(): void
    {
        Schema::connection('tenant')->table('payment_requests', function (Blueprint $table) {
            $table->dropConstrainedForeignId('instalment_id');
            $table->dropColumn('instalment_sequence');
        });
        Schema::connection('tenant')->dropIfExists('instalments');
        Schema::connection('tenant')->dropIfExists('package_instalment_plans');
    }
};
