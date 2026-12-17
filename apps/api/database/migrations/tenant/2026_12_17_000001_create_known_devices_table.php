<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Devices each person has signed in from with a password, so a sign-in from a new one can be mailed to them. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::connection('tenant')->create('known_devices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained('tenant_users')->cascadeOnDelete();
            $table->char('device_hash', 64);
            $table->timestamp('last_seen_at');
            $table->timestamps();

            $table->unique(['user_id', 'device_hash']);
        });
    }

    public function down(): void
    {
        Schema::connection('tenant')->dropIfExists('known_devices');
    }
};
