<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * ADR-012 §5 (SEG-6): what each tenant pays the platform, set by the super admin.
 *
 * - tenant_plans: one current plan per tenant (changes are audited). `monthly` = an invoice every month,
 *   `lifetime` = one invoice. A tenant without a row is not billed (existing tenants are never locked out).
 * - platform_invoices: the tenant uploads a transfer proof, the super admin marks it paid or sends it back.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tenant_plans', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('tenant_id')->unique()->constrained('tenants')->cascadeOnDelete();
            $table->string('billing_cycle', 16); // monthly | lifetime
            $table->decimal('amount', 12, 2);
            $table->string('currency', 3)->default('SAR');
            $table->unsignedSmallInteger('grace_days')->default(7);
            $table->date('starts_at');
            $table->date('next_due_at')->nullable(); // monthly only
            $table->string('status', 16)->default('active'); // active | past_due | cancelled
            $table->text('notes')->nullable();
            $table->string('updated_by')->nullable();
            $table->timestamps();
        });

        Schema::create('platform_invoices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->string('billing_cycle', 16);
            $table->date('period_start');
            $table->date('period_end')->nullable(); // null for lifetime
            $table->decimal('amount', 12, 2);
            $table->string('currency', 3)->default('SAR');
            $table->date('due_at');
            $table->string('status', 16)->default('pending'); // pending | submitted | paid | void
            $table->string('proof_path')->nullable();
            $table->string('reference', 100)->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->string('reviewed_by')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('decision_note')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'period_start']);
            $table->index(['status', 'due_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('platform_invoices');
        Schema::dropIfExists('tenant_plans');
    }
};
