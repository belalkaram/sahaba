<?php

namespace App\Http\Controllers\Api\Billing;

use App\Domain\Billing\Services\CashPaymentService;
use App\Domain\Billing\Services\InstalmentService;
use App\Http\Controllers\Controller;
use App\Models\Instalment;
use App\Models\Package;
use App\Models\Student;
use App\Models\Subscription;
use App\Support\ApiResponse;
use App\Support\Authorization\ScopeResolver;
use App\Support\Dialect;
use DomainException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Cash at the centre's desk (`payments.record_cash`: owner, centre admin, finance). */
class CashPaymentController extends Controller
{
    private const REFUSALS = [
        'IDEMPOTENCY_KEY_REUSED' => 'هذا الطلب مستخدم لعملية ثانية. حدّث الصفحة وحاول من جديد.',
        'PAYMENT_ALREADY_PENDING' => 'فيه طلب دفع لنفس الباقة ينتظر المراجعة. راجعه بدل تسجيل دفع جديد.',
        'PAYMENT_ALREADY_MADE' => 'الطالب دافع هذه الباقة عن نفس الفترة.',
        'INSTALMENTS_NOT_OFFERED' => 'هذه الباقة لا تُتيح الدفع بالتقسيط.',
    ];

    /** What this student can pay for now. */
    public function options(Request $request, string $studentId, InstalmentService $instalments): JsonResponse
    {
        $student = Student::with('user')->findOrFail($studentId);
        ScopeResolver::authorize($request->user(), 'students.view', $student, 'لا يمكنك عرض طالب خارج نطاقك.');

        return ApiResponse::success([
            'student' => ['id' => $student->id, 'name' => $student->user?->name, 'student_code' => $student->student_code],
            'packages' => Package::where('status', 'active')->orderBy('name')->get()->map(fn (Package $package) => [
                'id' => $package->id,
                'name' => $package->name,
                'price' => $package->price,
                'currency' => $package->currency ?? Dialect::currency(),
                'billing_cycle' => $package->billing_cycle,
                'first_instalment' => $instalments->firstPartAmount($package),
            ]),
            'instalments' => Instalment::with('package:id,name,currency')->where('student_id', $student->id)->where('status', 'pending')->orderBy('due_at')->get()
                ->map(fn (Instalment $part) => [
                    'id' => $part->id,
                    'sequence' => $part->sequence,
                    'amount' => $part->amount,
                    'currency' => $part->package?->currency ?? Dialect::currency(),
                    'due_at' => $part->due_at,
                    'package_name' => $part->package?->name,
                ]),
            'subscriptions' => Subscription::with('package:id,name')->where('student_id', $student->id)->where('status', 'active')->orderByDesc('starts_at')->get()
                ->map(fn (Subscription $s) => ['id' => $s->id, 'package_name' => $s->package?->name, 'period_month' => $s->period_month, 'ends_at' => $s->ends_at]),
        ]);
    }

    public function store(Request $request, CashPaymentService $cash): JsonResponse
    {
        $validated = $request->validate([
            'student_id' => 'required|uuid|exists:tenant.students,id',
            'package_id' => 'required_without:instalment_id|nullable|uuid',
            'instalment_id' => 'nullable|uuid',
            'pay_in_instalments' => 'nullable|boolean',
            'period_month' => ['nullable', 'string', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'reference_code' => 'nullable|string|max:100',
            'notes' => 'nullable|string|max:500',
            'idempotency_key' => 'required|string|min:8|max:100',
        ]);
        $student = Student::findOrFail($validated['student_id']);
        ScopeResolver::authorize($request->user(), 'students.view', $student, 'لا يمكنك تسجيل دفع لطالب خارج نطاقك.');

        try {
            $result = $cash->record($student, $validated, $validated['idempotency_key'], $request->user());
        } catch (DomainException $e) {
            if (! isset(self::REFUSALS[$e->getMessage()])) {
                throw $e;
            }

            return ApiResponse::error($e->getMessage(), self::REFUSALS[$e->getMessage()], Response::HTTP_CONFLICT);
        }

        return ApiResponse::success([
            'payment_request' => $result['payment_request']->load(['student.user', 'package']),
            'already_recorded' => ! $result['created'],
        ], $result['created'] ? Response::HTTP_CREATED : Response::HTTP_OK);
    }
}
