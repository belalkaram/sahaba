<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * ADR-012 §3: adult learners (content creators) come from any country. ISO-3166 alpha-2, nullable:
 * school students keep the Saudi profile (region, governorate, stage) and leave it empty.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::connection('tenant')->table('students', function (Blueprint $table) {
            $table->string('country', 2)->nullable();
        });
    }

    public function down(): void
    {
        Schema::connection('tenant')->table('students', function (Blueprint $table) {
            $table->dropColumn('country');
        });
    }
};
