<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** ADR-012 §7: instalments the teacher allows for a package. */
class PackageInstalmentPlan extends TenantModel
{
    protected $fillable = ['package_id', 'instalment_count', 'grace_days', 'is_active'];

    protected $casts = ['instalment_count' => 'integer', 'grace_days' => 'integer', 'is_active' => 'boolean'];

    public function package(): BelongsTo
    {
        return $this->belongsTo(Package::class);
    }

    /**
     * Part amounts in cents-safe decimals: equal parts, the remainder on the first part.
     *
     * @return list<string>
     */
    public function amountsFor(string|float $price): array
    {
        $cents = (int) round(((float) $price) * 100);
        $count = $this->instalment_count;
        $base = intdiv($cents, $count);
        $parts = array_fill(0, $count, $base);
        $parts[0] += $cents - $base * $count;

        return array_map(fn (int $c) => number_format($c / 100, 2, '.', ''), $parts);
    }
}
