<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Only exceptions are stored: nothing here means everything is open. scope_key: '*' | tenant type | tenant id.
        Schema::create('access_policies', function (Blueprint $table) {
            $table->id();
            $table->string('scope', 16);
            $table->string('scope_key', 64);
            $table->jsonb('rules');
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
            $table->unique(['scope', 'scope_key']);
        });

        Schema::create('access_policy_changes', function (Blueprint $table) {
            $table->id();
            $table->string('scope', 16);
            $table->string('scope_key', 64);
            $table->jsonb('before');
            $table->jsonb('after');
            $table->unsignedInteger('version');
            $table->string('reason', 500);
            $table->string('actor_id', 64);
            $table->foreignId('reverts_id')->nullable()->constrained('access_policy_changes')->nullOnDelete();
            $table->timestamp('created_at');
            $table->index(['scope', 'scope_key', 'id']);
        });

        // Role templates the super admin changed. scope of a template: tenant type or '*'.
        Schema::create('platform_role_templates', function (Blueprint $table) {
            $table->id();
            $table->string('role', 50);
            $table->string('tenant_type', 32)->default('*');
            $table->string('label', 120)->nullable();
            $table->jsonb('permissions');
            $table->jsonb('hidden_pages')->nullable();
            $table->unsignedInteger('version')->default(1);
            $table->timestamps();
            $table->unique(['role', 'tenant_type']);
        });

        Schema::table('platform_tokens', fn (Blueprint $table) => $table->timestamp('confirmed_at')->nullable());
    }

    public function down(): void
    {
        Schema::table('platform_tokens', fn (Blueprint $table) => $table->dropColumn('confirmed_at'));
        Schema::dropIfExists('platform_role_templates');
        Schema::dropIfExists('access_policy_changes');
        Schema::dropIfExists('access_policies');
    }
};
