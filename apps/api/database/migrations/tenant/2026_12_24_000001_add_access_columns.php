<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Columns, not tables: both rows are already read once per request, so this costs no query and no join.
        Schema::connection('tenant')->table('roles', fn (Blueprint $table) => $table->jsonb('hidden_pages')->nullable());
        Schema::connection('tenant')->table('tenant_users', fn (Blueprint $table) => $table->jsonb('access_override')->nullable());
    }

    public function down(): void
    {
        Schema::connection('tenant')->table('tenant_users', fn (Blueprint $table) => $table->dropColumn('access_override'));
        Schema::connection('tenant')->table('roles', fn (Blueprint $table) => $table->dropColumn('hidden_pages'));
    }
};
