<?php

namespace App\Domain\Billing\ValueObjects;

/**
 * Query filters of the platform cross-tenant payment review list (GET /platform/payments).
 */
class PlatformPaymentFilters
{
    public function __construct(
        public readonly ?string $tenantId = null,
        public readonly string $status = 'all',
        public readonly ?string $periodMonth = null,
        public readonly string $search = '',
        public readonly int $page = 1,
        public readonly int $perPage = 25,
    ) {}

    /**
     * Same parsing and bounds the endpoint has always used: per_page 5..100 (default 25), page >= 1.
     */
    public static function fromQuery(array $query): self
    {
        return new self(
            tenantId: ! empty($query['tenant_id']) ? (string) $query['tenant_id'] : null,
            status: (string) ($query['status'] ?? 'all'),
            periodMonth: ! empty($query['period_month']) ? (string) $query['period_month'] : null,
            search: trim((string) ($query['search'] ?? '')),
            page: max((int) ($query['page'] ?? 1), 1),
            perPage: min(max((int) ($query['per_page'] ?? 25), 5), 100),
        );
    }

    /** Rows each tenant must contribute so that the merged page is exact. */
    public function window(): int
    {
        return $this->page * $this->perPage;
    }

    public function offset(): int
    {
        return ($this->page - 1) * $this->perPage;
    }
}
