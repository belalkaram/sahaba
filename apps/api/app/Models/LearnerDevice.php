<?php

namespace App\Models;

/** ADR-012 §4: a device an adult learner signed in from. */
class LearnerDevice extends TenantModel
{
    protected $fillable = ['user_id', 'device_id', 'user_agent', 'first_seen_at', 'last_seen_at'];

    protected $casts = [
        'first_seen_at' => 'datetime',
        'last_seen_at' => 'datetime',
    ];
}
