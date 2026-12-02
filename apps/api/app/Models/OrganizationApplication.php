<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** F6 / OD-26: an organization's sign-up, reviewed by the platform before a tenant exists (control DB). */
class OrganizationApplication extends Model
{
    use HasUuids;

    protected $fillable = [
        'name', 'slug', 'organization_kind', 'services', 'city', 'admin_name', 'admin_email', 'admin_phone',
        'password_hash', 'tracking_hash', 'status', 'tenant_id', 'reviewed_by', 'reviewed_by_name', 'reviewed_at', 'decision_note',
    ];

    protected $hidden = ['password_hash', 'tracking_hash'];

    protected $casts = [
        'services' => 'array',
        'reviewed_at' => 'datetime',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public static function hashTrackingCode(string $code): string
    {
        return hash('sha256', $code);
    }

    public function isPending(): bool
    {
        return $this->status === 'pending';
    }
}
