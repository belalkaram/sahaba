<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * PERF-08 / ADR-012: the dedupe key gets its own column so "was this already delivered?" is an index lookup
 * instead of `data LIKE '%…%'`. The partial unique index also makes a retried fan-out job insert nothing twice.
 *
 * No backfill: rows written before this migration keep `dedupe_key` inside `data` (still read by the bell and
 * by AnnouncementService::markBellRead) and are simply not matched by the new dedupe lookup. See ADR-012.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::connection('tenant')->table('notifications', function (Blueprint $table) {
            $table->string('dedupe_key')->nullable();
        });

        DB::connection('tenant')->statement(
            'CREATE UNIQUE INDEX notifications_dedupe_unique ON notifications (notifiable_type, notifiable_id, dedupe_key) WHERE dedupe_key IS NOT NULL'
        );
    }

    public function down(): void
    {
        DB::connection('tenant')->statement('DROP INDEX IF EXISTS notifications_dedupe_unique');

        Schema::connection('tenant')->table('notifications', function (Blueprint $table) {
            $table->dropColumn('dedupe_key');
        });
    }
};
