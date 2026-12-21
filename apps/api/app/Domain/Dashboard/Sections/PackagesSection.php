<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Models\Package;
use App\Models\TenantUser;

/** Active packages students can subscribe to: how many, and the first few with the fields the card shows. */
class PackagesSection implements DashboardSection
{
    public const LIST_LIMIT = 4;

    public function key(): string
    {
        return 'packages';
    }

    public function module(): ?string
    {
        return 'billing';
    }

    public function permissions(): array
    {
        return ['packages.view'];
    }

    public function compute(TenantUser $user): array
    {
        $active = Package::query()->where('status', 'active');

        $items = (clone $active)
            ->orderBy('created_at')
            ->orderBy('id')
            ->limit(self::LIST_LIMIT)
            ->get(['id', 'name', 'price', 'currency', 'billing_cycle', 'duration_months', 'duration_days', 'status'])
            ->map(fn (Package $package) => [
                'id' => $package->id,
                'name' => $package->name,
                'price' => $package->price === null ? null : (float) $package->price,
                'currency' => $package->currency,
                'billing_cycle' => $package->billing_cycle,
                'duration_months' => $package->duration_months,
                'duration_days' => $package->duration_days,
                'status' => $package->status,
            ])
            ->all();

        return [
            'active_count' => $active->count(),
            'items' => $items,
        ];
    }
}
