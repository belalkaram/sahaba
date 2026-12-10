<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** ADR-012 §5: what a tenant pays the platform (control DB). */
class TenantPlan extends Model
{
    use HasUuids;

    public const MONTHLY = 'monthly';

    public const LIFETIME = 'lifetime';

    protected $fillable = [
        'tenant_id', 'billing_cycle', 'amount', 'currency', 'grace_days', 'starts_at', 'next_due_at',
        'status', 'notes', 'updated_by',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'grace_days' => 'integer',
        'starts_at' => 'date',
        'next_due_at' => 'date',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}
