<?php

namespace App\Domain\Identity\Devices;

use App\Models\LearnerDevice;
use App\Models\Tenant;
use App\Models\TenantSetting;
use App\Models\TenantUser;
use App\Tenancy\TenantProfile;
use Illuminate\Support\Facades\DB;

/**
 * ADR-012 §4: a content creator chooses how many devices each learner may use (1–5, default 2).
 * Applies to student password logins in tenants whose learner profile is `adult`; other tenants keep codes (OD-38).
 */
class LearnerDeviceGuard
{
    public const DEFAULT_LIMIT = 2;

    public const MIN_LIMIT = 1;

    public const MAX_LIMIT = 5;

    public function appliesTo(TenantUser $user, Tenant $tenant): bool
    {
        return $user->type === 'student' && TenantProfile::learnerProfile($tenant->type) === 'adult';
    }

    public function limit(): int
    {
        $value = TenantSetting::getValue(TenantSetting::LEARNER_DEVICE_LIMIT, self::DEFAULT_LIMIT);

        return is_numeric($value) ? max(self::MIN_LIMIT, min(self::MAX_LIMIT, (int) $value)) : self::DEFAULT_LIMIT;
    }

    /**
     * Records the device or refuses it when the learner already uses `limit()` other devices.
     *
     * @throws DeviceLimitReachedException
     */
    public function admit(TenantUser $user, string $deviceId, ?string $userAgent): LearnerDevice
    {
        $limit = $this->limit();

        return DB::connection('tenant')->transaction(function () use ($user, $deviceId, $userAgent, $limit) {
            // Serialise concurrent logins of the same learner so two new devices cannot both pass the count.
            TenantUser::whereKey($user->id)->lockForUpdate()->first();

            $known = LearnerDevice::where('user_id', $user->id)->where('device_id', $deviceId)->first();
            if ($known) {
                $known->update(['last_seen_at' => now(), 'user_agent' => $userAgent]);

                return $known;
            }

            if (LearnerDevice::where('user_id', $user->id)->count() >= $limit) {
                throw new DeviceLimitReachedException($limit);
            }

            return LearnerDevice::create([
                'user_id' => $user->id,
                'device_id' => $deviceId,
                'user_agent' => $userAgent,
                'first_seen_at' => now(),
                'last_seen_at' => now(),
            ]);
        });
    }

    /** Owner action: forget every device of this learner (they sign in again on the devices they keep). */
    public function reset(TenantUser $user): int
    {
        return LearnerDevice::where('user_id', $user->id)->delete();
    }
}
