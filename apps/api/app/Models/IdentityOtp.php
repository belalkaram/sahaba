<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

/** ADR-003: a one-time code sent over WhatsApp. Only a keyed hash is stored; single use; limited attempts. */
class IdentityOtp extends Model
{
    use HasUuids;

    public $timestamps = false;

    protected $fillable = ['phone', 'code_hash', 'expires_at', 'attempts', 'consumed_at', 'created_at'];

    protected $casts = ['expires_at' => 'datetime', 'consumed_at' => 'datetime', 'created_at' => 'datetime'];
}
