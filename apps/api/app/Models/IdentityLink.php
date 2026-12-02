<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** ADR-003: an invitation (then an accepted link) between a phone and one tenant user. */
class IdentityLink extends Model
{
    use HasUuids;

    protected $fillable = [
        'phone', 'identity_id', 'tenant_id', 'tenant_user_id', 'user_name', 'persona', 'status',
        'invited_by', 'invited_by_name', 'accepted_at', 'revoked_at',
    ];

    protected $casts = ['accepted_at' => 'datetime', 'revoked_at' => 'datetime'];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}
