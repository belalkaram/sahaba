<?php

namespace App\Models;

class KnownDevice extends TenantModel
{
    protected $table = 'known_devices';

    protected $fillable = ['user_id', 'device_hash', 'last_seen_at'];

    protected $casts = ['last_seen_at' => 'datetime'];
}
