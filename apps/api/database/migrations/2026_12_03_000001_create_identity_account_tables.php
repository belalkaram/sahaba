<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** ADR-003 (control DB): one person = one verified phone (`identity_accounts`; the older `global_identities` is the M3-001 student table and is left alone); per-tenant links by invitation + OTP. */
    public function up(): void
    {
        Schema::create('identity_accounts', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('phone', 20)->unique();
            $table->string('status', 16)->default('active');
            $table->timestamp('last_login_at')->nullable();
            $table->timestamps();
        });

        Schema::create('identity_links', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('phone', 20)->index();
            $table->foreignUuid('identity_id')->nullable()->constrained('identity_accounts')->nullOnDelete();
            $table->foreignUuid('tenant_id')->constrained('tenants')->cascadeOnDelete();
            $table->uuid('tenant_user_id'); // lives in the tenant schema, so no foreign key
            $table->string('user_name');
            $table->string('persona', 16); // staff | student | parent (snapshot: listing workspaces never opens a tenant DB)
            $table->string('status', 16)->default('invited'); // invited | active | revoked
            $table->string('invited_by')->nullable();
            $table->string('invited_by_name')->nullable();
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->unique(['tenant_id', 'tenant_user_id']);
            $table->index(['identity_id', 'status']);
        });

        Schema::create('identity_otps', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('phone', 20)->index();
            $table->string('code_hash', 64);
            $table->timestamp('expires_at');
            $table->unsignedSmallInteger('attempts')->default(0);
            $table->timestamp('consumed_at')->nullable();
            $table->timestamp('created_at')->useCurrent();
        });

        Schema::create('identity_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('identity_id')->constrained('identity_accounts')->cascadeOnDelete();
            $table->string('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('identity_sessions');
        Schema::dropIfExists('identity_otps');
        Schema::dropIfExists('identity_links');
        Schema::dropIfExists('identity_accounts');
    }
};
