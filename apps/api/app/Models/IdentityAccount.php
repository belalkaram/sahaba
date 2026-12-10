<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * ADR-003: a person known by one verified phone. Grants nothing by itself; permissions stay per tenant.
 * Not the M3-001 `GlobalIdentity` (student-only, email/phone matched); this one is linked only by invitation + OTP.
 */
class IdentityAccount extends Model
{
    use HasUuids;

    protected $fillable = ['phone', 'status', 'last_login_at'];

    protected $casts = ['last_login_at' => 'datetime'];

    public function links(): HasMany
    {
        return $this->hasMany(IdentityLink::class, 'identity_id');
    }
}
