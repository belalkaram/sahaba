<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AccessPolicyChange extends Model
{
    public $timestamps = false;

    protected $fillable = ['scope', 'scope_key', 'before', 'after', 'version', 'reason', 'actor_id', 'reverts_id', 'created_at'];

    protected $casts = ['before' => 'array', 'after' => 'array', 'version' => 'integer', 'created_at' => 'datetime'];
}
