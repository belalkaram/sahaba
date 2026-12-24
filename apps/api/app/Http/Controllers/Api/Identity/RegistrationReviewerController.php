<?php

namespace App\Http\Controllers\Api\Identity;

use App\Domain\Authorization\Services\AssistantDelegation;
use App\Http\Controllers\Api\Billing\PaymentReviewerController;

/** OD-62: a teacher chooses which assistants may decide on registration requests. Same rules as payment reviewers. */
class RegistrationReviewerController extends PaymentReviewerController
{
    protected const JOB = AssistantDelegation::REGISTRATIONS;
}
