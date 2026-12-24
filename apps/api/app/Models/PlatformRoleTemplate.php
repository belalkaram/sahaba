<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * DAC-6: what the super admin changed in a built-in role, for one tenant type or all ('*').
 *
 * @property array<string, string|null> $permissions differences from the catalog: name => scope, null = taken away
 * @property list<string>|null $hidden_pages
 */
class PlatformRoleTemplate extends Model
{
    protected $fillable = ['role', 'tenant_type', 'label', 'permissions', 'hidden_pages', 'version'];

    protected $casts = ['permissions' => 'array', 'hidden_pages' => 'array', 'version' => 'integer'];
}
