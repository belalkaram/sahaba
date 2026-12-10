<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\HasMany;

class Branch extends TenantModel
{
    protected $table = 'branches';

    protected $fillable = [
        'name',
        'code',
        'status',
        'ownership',
        'host_name',
        'address',
        'city',
        'map_url',
        'contact_phone',
    ];

    public function classrooms(): HasMany
    {
        return $this->hasMany(Classroom::class, 'branch_id');
    }
}
