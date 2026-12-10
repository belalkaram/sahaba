<?php

namespace App\Models;

use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** ADR-012 §7: one part of a learner's instalment schedule. */
class Instalment extends TenantModel
{
    protected $fillable = [
        'student_id', 'package_id', 'subscription_id', 'sequence', 'total', 'amount', 'currency',
        'due_at', 'grace_days', 'status', 'paid_at',
    ];

    protected $casts = [
        'amount' => 'decimal:2',
        'due_at' => 'date',
        'paid_at' => 'datetime',
        'sequence' => 'integer',
        'total' => 'integer',
        'grace_days' => 'integer',
    ];

    public function subscription(): BelongsTo
    {
        return $this->belongsTo(Subscription::class);
    }

    public function package(): BelongsTo
    {
        return $this->belongsTo(Package::class);
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class);
    }

    public function isOverdue(?\DateTimeInterface $today = null): bool
    {
        $today = $today ? CarbonImmutable::instance($today) : CarbonImmutable::today();

        return $this->status === 'pending' && $this->due_at->copy()->addDays($this->grace_days)->lt($today);
    }
}
