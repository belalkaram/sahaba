<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * F6 / G-6 (OD-26, owner decision 2026-12-02: a separate applications table).
     * An organization that signs up from /register-school is an application first; the platform
     * super admin approves it (then the tenant is provisioned) or rejects it. Independent teachers
     * are still activated immediately.
     */
    public function up(): void
    {
        Schema::create('organization_applications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('slug', 40);
            $table->string('organization_kind', 20);
            $table->json('services');
            $table->string('city', 100)->nullable();
            $table->string('admin_name');
            $table->string('admin_email');
            $table->string('admin_phone', 30)->nullable();
            // The password the applicant chose, hashed; cleared once the tenant is created or rejected.
            $table->string('password_hash')->nullable();
            // sha256 of the secret the applicant uses to follow the review (never stored in clear).
            $table->string('tracking_hash', 64)->nullable();
            $table->string('status', 16)->default('pending'); // pending | approved | rejected
            $table->foreignUuid('tenant_id')->nullable()->constrained('tenants')->nullOnDelete();
            $table->string('reviewed_by')->nullable();
            $table->string('reviewed_by_name')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('decision_note')->nullable();
            $table->timestamps();

            $table->index(['status', 'created_at']);
            $table->index('slug');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('organization_applications');
    }
};
