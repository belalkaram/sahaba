<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Platform-set public labels for an academy's hero meta line (kind · city · online · offline).
 * Null for a key means "use the public page's default wording". Set only by the platform admin.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $table->json('public_labels')->nullable()->after('brand_settings');
        });
    }

    public function down(): void
    {
        Schema::table('tenants', function (Blueprint $table) {
            $table->dropColumn('public_labels');
        });
    }
};
