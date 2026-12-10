<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** ADR-012 §5: one period (monthly) or the single charge (lifetime) a tenant owes the platform. */
class PlatformInvoice extends Model
{
    use HasUuids;

    protected $fillable = [
        'tenant_id', 'billing_cycle', 'period_start', 'period_end', 'amount', 'currency', 'due_at', 'status',
        'proof_path', 'reference', 'submitted_at', 'reviewed_by', 'reviewed_at', 'decision_note',
    ];

    protected $hidden = ['proof_path'];

    protected $casts = [
        'amount' => 'decimal:2',
        'period_start' => 'date',
        'period_end' => 'date',
        'due_at' => 'date',
        'submitted_at' => 'datetime',
        'reviewed_at' => 'datetime',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }

    public function isOpen(): bool
    {
        return in_array($this->status, ['pending', 'submitted'], true);
    }
}
