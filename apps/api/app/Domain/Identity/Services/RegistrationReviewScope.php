<?php

namespace App\Domain\Identity\Services;

use App\Domain\Authorization\Services\AssistantDelegation;
use App\Models\TenantUser;

/**
 * OD-62: who decides on registration requests. At `tenant` scope, the management. At `assigned` scope, an assistant whom
 * a teacher allowed; a request names no teacher, so that assistant sees all of the academy's requests.
 */
class RegistrationReviewScope
{
    public const PERMISSION = 'registrations.review';

    public function __construct(private readonly AssistantDelegation $delegation) {}

    public function canReview(TenantUser $user): bool
    {
        return match ($user->permissionScope(self::PERMISSION)) {
            'tenant' => true,
            'assigned' => $this->delegation->teachersOf(AssistantDelegation::REGISTRATIONS, $user->staff) !== [],
            default => false,
        };
    }
}
