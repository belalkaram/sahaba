<?php

namespace App\Domain\Identity\Services;

use App\Models\TenantToken;
use App\Models\TenantUser;

/** DAC-2: ends sessions when what they were opened with is no longer valid (card, device, password, account status). */
class SessionRevoker
{
    /** @return int sessions ended */
    public function revokeFor(TenantUser|string|null $user): int
    {
        $id = $user instanceof TenantUser ? $user->id : $user;

        return $id === null ? 0 : TenantToken::where('user_id', $id)->delete();
    }
}
