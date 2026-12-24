<?php

namespace App\Domain\Dashboard\Sections;

use App\Domain\Dashboard\Contracts\DashboardSection;
use App\Domain\Identity\Services\RegistrationReviewScope;
use App\Models\StudentRegistrationRequest;
use App\Models\TenantUser;

/** Sign-up requests waiting for a decision (same rule as `GET /registration-requests`). */
class RegistrationsSection implements DashboardSection
{
    public function __construct(private readonly RegistrationReviewScope $reviewers) {}

    public function key(): string
    {
        return 'registrations';
    }

    public function module(): ?string
    {
        return null;
    }

    public function permissions(): array
    {
        return [RegistrationReviewScope::PERMISSION];
    }

    public function compute(TenantUser $user): array
    {
        // OD-62: an assistant holds the permission but sees nothing until a teacher allows them.
        if (! $this->reviewers->canReview($user)) {
            return [];
        }

        return ['pending_count' => StudentRegistrationRequest::where('status', 'pending')->count()];
    }
}
