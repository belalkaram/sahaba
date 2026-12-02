<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** ADR-003: the platform-level session of a verified phone. It opens no tenant data; it only lists/opens workspaces. */
class IdentitySession extends Model
{
    use HasUuids;

    protected $fillable = ['identity_id', 'token_hash', 'expires_at', 'last_used_at'];

    protected $casts = ['expires_at' => 'datetime', 'last_used_at' => 'datetime'];

    public function identity(): BelongsTo
    {
        return $this->belongsTo(IdentityAccount::class, 'identity_id');
    }
}
