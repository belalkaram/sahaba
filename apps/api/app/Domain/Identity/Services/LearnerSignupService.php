<?php

namespace App\Domain\Identity\Services;

use App\Models\Student;
use App\Models\Tenant;
use App\Tenancy\TenantProfile;

/**
 * ADR-012 §3: an adult learner signs up directly with a content creator (no review, no parent, no
 * school profile). The account starts with no access: content opens only through a purchase
 * (payment → subscription → entitlement), so sign-up grants nothing by itself.
 */
class LearnerSignupService
{
    public function __construct(protected UserManagementService $users) {}

    public function isOpen(Tenant $tenant): bool
    {
        return TenantProfile::learnerProfile($tenant->type) === 'adult'
            && $tenant->status === 'active'
            && (bool) $tenant->accepts_registrations;
    }

    /**
     * @param  array{name: string, email: string, phone: ?string, country: string, password: string}  $data
     */
    public function signup(array $data): Student
    {
        // createStudent checks unique email/phone, the seat quota (ADR-006) and refuses parent data.
        return $this->users->createStudent([
            'name' => $data['name'],
            'email' => $data['email'],
            'phone' => $data['phone'] ?? null,
            'country' => $data['country'],
            'password' => $data['password'],
        ], null);
    }
}
