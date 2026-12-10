<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

return new class extends Migration
{
    /**
     * G-1 (docs/system-map/04-gaps.md): tenants created with `services` got feature rows named after
     * `tenant_profiles` (`courses`, `assessments`, `attendance`…) instead of the real modules, so
     * `assessment` and `parents` (and `credentials` for online-only tenants) were written as disabled.
     *
     * Only tenants that carry those legacy rows went through the broken path; a tenant without them
     * is left alone, because its switches may have been set on purpose from the platform console.
     */
    private const LEGACY_KEYS = ['courses', 'assessments', 'meetings', 'media', 'attendance', 'classes', 'sessions'];

    public function up(): void
    {
        $tenantIds = DB::table('tenant_features')
            ->whereIn('feature_key', self::LEGACY_KEYS)
            ->distinct()
            ->pluck('tenant_id');

        foreach ($tenantIds as $tenantId) {
            $legacy = DB::table('tenant_features')
                ->where('tenant_id', $tenantId)
                ->whereIn('feature_key', self::LEGACY_KEYS)
                ->pluck('enabled', 'feature_key');

            $wanted = [
                // `assessments` was written for the online service, so it carries the tenant's choice.
                'assessment' => (bool) ($legacy['assessments'] ?? false),
                'credentials' => true, // OD-38: a student = a code, online or offline.
                'parents' => true,     // OD-33: every student has a parent.
            ];

            foreach ($wanted as $key => $enabled) {
                $updated = DB::table('tenant_features')
                    ->where('tenant_id', $tenantId)
                    ->where('feature_key', $key)
                    ->update(['enabled' => $enabled, 'updated_at' => now()]);

                if ($updated === 0) {
                    DB::table('tenant_features')->insert([
                        'id' => (string) Str::uuid(),
                        'tenant_id' => $tenantId,
                        'feature_key' => $key,
                        'enabled' => $enabled,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);
                }
            }

            DB::table('tenant_features')
                ->where('tenant_id', $tenantId)
                ->whereIn('feature_key', self::LEGACY_KEYS)
                ->delete();
        }
    }

    public function down(): void
    {
        // Data repair: the broken rows are not restored.
    }
};
