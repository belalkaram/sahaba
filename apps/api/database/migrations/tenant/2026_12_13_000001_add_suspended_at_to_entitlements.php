<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Audit 2026-12-12 (Backend #4): an overdue instalment suspends access by turning entitlements off; paying it
 * turned *every* entitlement of the subscription back on, including ones staff had revoked by hand. Now only
 * entitlements the instalment rule itself switched off (marked with `suspended_at`) come back.
 *
 * Backfill: inactive entitlements of subscriptions that are suspended right now get `suspended_at`, so they
 * still come back when the student pays, exactly as before. A hand revocation made before this migration on a
 * suspended subscription cannot be told apart and keeps the old behaviour (restored on payment).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::connection('tenant')->table('entitlements', function (Blueprint $table) {
            $table->timestamp('suspended_at')->nullable();
        });

        DB::connection('tenant')->table('entitlements')
            ->where('is_active', false)
            ->whereIn('subscription_id', DB::connection('tenant')->table('subscriptions')->where('status', 'suspended')->select('id'))
            ->update(['suspended_at' => now()]);
    }

    public function down(): void
    {
        Schema::connection('tenant')->table('entitlements', function (Blueprint $table) {
            $table->dropColumn('suspended_at');
        });
    }
};
