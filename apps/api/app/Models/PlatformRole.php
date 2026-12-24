<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class PlatformRole extends Model
{
    protected $table = 'platform_roles';

    protected $fillable = [
        'name',
        'label',
        'description',
        'permissions',
    ];

    protected $casts = ['permissions' => 'array'];

    /** @return string[] */
    public function permissionList(): array
    {
        return $this->permissions ?? config("platform_authorization.roles.{$this->name}", []);
    }

    public function users(): BelongsToMany
    {
        return $this->belongsToMany(PlatformUser::class, 'platform_user_roles', 'role_id', 'user_id');
    }
}
