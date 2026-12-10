<?php

namespace App\Domain\Platform\Billing;

use App\Support\ApiResponse;
use Illuminate\Http\JsonResponse;
use RuntimeException;
use Symfony\Component\HttpFoundation\Response;

/** ADR-012 §5: the tenant's platform invoice is overdue past its grace period. */
class PlanPastDueException extends RuntimeException
{
    public function __construct()
    {
        parent::__construct('PLAN_PAST_DUE');
    }

    public function render(): JsonResponse
    {
        return ApiResponse::error(
            'PLAN_PAST_DUE',
            'اشتراكك في المنصة متأخر السداد. لا يمكن إضافة مشتركين أو محتوى جديد حتى يتم الدفع.',
            Response::HTTP_PAYMENT_REQUIRED,
        );
    }
}
