<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * ADR-012 §4: devices a learner of a content creator signed in from with a password. The creator sets how many
 * (`learner_device_limit`); codes and `device_bindings` are not used by this tenant type.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::connection('tenant')->create('learner_devices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignUuid('user_id')->constrained('tenant_users')->cascadeOnDelete();
            $table->string('device_id', 100);
            $table->string('user_agent', 255)->nullable();
            $table->timestamp('first_seen_at');
            $table->timestamp('last_seen_at');
            $table->timestamps();

            $table->unique(['user_id', 'device_id']);
        });
    }

    public function down(): void
    {
        Schema::connection('tenant')->dropIfExists('learner_devices');
    }
};
