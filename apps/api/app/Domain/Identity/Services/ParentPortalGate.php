<?php

namespace App\Domain\Identity\Services;

use App\Models\Tenant;
use App\Models\TenantUser;

/**
 * G-7: the `parents` module is the parent *portal* (signing in and the parent screens).
 * Parent records stay mandatory (OD-33) and still receive notifications; only the account is closed.
 *
 * Persona follows AuthPayloadBuilder: a student profile wins, then a parent profile.
 */
class ParentPortalGate
{
    public const ERROR_CODE = 'MODULE_DISABLED';

    public const MESSAGE = 'بوابة أولياء الأمور غير مفعّلة في هذه المؤسسة.';

    public static function isClosedFor(TenantUser $user, ?Tenant $tenant): bool
    {
        // Cheap check first: the feature rows are loaded once per tenant; profiles are queried only when closed.
        if (! $tenant || $tenant->hasFeature('parents')) {
            return false;
        }

        $user->loadMissing(['student', 'parentProfile']);

        return ! $user->student && (bool) $user->parentProfile;
    }
}
