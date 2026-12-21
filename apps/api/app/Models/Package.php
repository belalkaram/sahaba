<?php

namespace App\Models;

use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Package extends TenantModel
{
    protected $table = 'packages';

    protected $fillable = [
        'name',
        'code',
        'description',
        'price',
        'currency',
        'billing_cycle',
        'duration_months',
        'duration_days',
        'status',
        'features',
    ];

    protected $casts = [
        'price' => 'decimal:2',
        'features' => 'array',
        'duration_months' => 'integer',
        'duration_days' => 'integer',
    ];

    /** The academy sets the length itself: `duration_months` + `duration_days`. */
    public const CYCLE_CUSTOM = 'custom';

    public const CYCLES = ['monthly', 'term', 'yearly', 'one_time', self::CYCLE_CUSTOM];

    /** End of a custom-length subscription that starts at $start. */
    public function customEndFrom(CarbonInterface $start): CarbonInterface
    {
        return $start->copy()->addMonthsNoOverflow((int) $this->duration_months)->addDays((int) $this->duration_days);
    }

    public function instalmentPlan(): HasOne
    {
        return $this->hasOne(PackageInstalmentPlan::class, 'package_id');
    }

    public function entitlements(): HasMany
    {
        return $this->hasMany(PackageEntitlement::class, 'package_id');
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(Subscription::class, 'package_id');
    }

    public function paymentRequests(): HasMany
    {
        return $this->hasMany(PaymentRequest::class, 'package_id');
    }
}
