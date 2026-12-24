<?php

namespace App\Domain\Dashboard\Contracts;

use App\Models\TenantUser;

/**
 * One block of the staff dashboard summary (PERF-07).
 *
 * A section is computed only when the organization has its module enabled and the caller holds, with a staff
 * scope, at least one of its permissions — the same permission that guards the underlying list endpoint.
 * Otherwise it is left out of the response (never faked). Counts and sums are computed in SQL and follow the
 * caller's scope exactly like the list endpoint does.
 */
interface DashboardSection
{
    /** Response key, e.g. `students`. */
    public function key(): string;

    /** Organization module that must be enabled (`tenant.module:`), or null for core data. */
    public function module(): ?string;

    /**
     * The caller needs at least one of these permissions (with a staff scope).
     *
     * @return list<string>
     */
    public function permissions(): array;

    /** @return array<string, mixed> `[]` = not for this caller after all: the section is left out */
    public function compute(TenantUser $user): array;
}
