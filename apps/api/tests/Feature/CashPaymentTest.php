<?php

namespace Tests\Feature;

use App\Models\AuditLog;
use App\Models\Entitlement;
use App\Models\Package;
use App\Models\PaymentRequest;
use App\Models\Student;
use App\Models\Subscription;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** Cash at the desk: one press, one payment, through the same approval as every other payment. */
class CashPaymentTest extends TestCase
{
    use MakesAcademy, RefreshDatabase;

    private Student $student;

    private Package $package;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('off-cash');
        $this->student = $this->student('طالب');
        $this->package = Package::create(['name' => 'باقة الشهر', 'price' => 300, 'currency' => 'SAR', 'billing_cycle' => 'monthly', 'status' => 'active']);
    }

    private function pay(array $with = [])
    {
        return $this->postJson('/api/v1/cash-payments', $with + ['student_id' => $this->student->id, 'package_id' => $this->package->id, 'idempotency_key' => 'desk-key-0001']);
    }

    public function test_only_the_desk_roles_may_record_cash(): void
    {
        foreach (['teacher', 'assistant', 'branch_manager'] as $role) {
            $this->as($this->staff($role, $role));
            $this->pay()->assertForbidden();
            $this->getJson("/api/v1/cash-payments/students/{$this->student->id}")->assertForbidden();
        }
        $this->as($this->student);
        $this->pay()->assertForbidden();
        $this->assertSame(0, PaymentRequest::count());

        foreach (['owner', 'center_admin', 'finance'] as $i => $role) {
            $this->as($this->staff($role, $role));
            $this->getJson("/api/v1/cash-payments/students/{$this->student->id}")->assertOk()->assertJsonPath('data.packages.0.id', $this->package->id);
            $this->pay(['idempotency_key' => "desk-key-{$role}", 'period_month' => '2027-0'.($i + 1)])->assertCreated();
        }
    }

    public function test_one_press_opens_the_subscription_once(): void
    {
        $this->as($this->staff('المالية', 'finance'));
        // The price is the package's, whatever the request says.
        $id = $this->pay(['amount' => 1])->assertCreated()->assertJsonPath('data.payment_request.status', 'approved')->json('data.payment_request.id');
        $this->pay()->assertOk()->assertJsonPath('data.already_recorded', true)->assertJsonPath('data.payment_request.id', $id);

        $this->assertEquals(300, PaymentRequest::sole()->amount);
        $this->assertSame('cash', PaymentRequest::sole()->payment_method);
        $this->assertSame(1, Subscription::where('status', 'active')->count());
        $this->assertGreaterThan(0, Entitlement::where('student_id', $this->student->id)->where('is_active', true)->count());
        $this->assertSame(1, AuditLog::where('action', 'payment.cash_recorded')->count());

        $this->pay(['idempotency_key' => 'desk-key-0002'])->assertStatus(409)->assertJsonPath('error.code', 'PAYMENT_ALREADY_MADE');
        $this->pay(['student_id' => $this->student('ثاني')->id])->assertStatus(409)->assertJsonPath('error.code', 'IDEMPOTENCY_KEY_REUSED');
    }

    public function test_a_request_left_pending_by_a_failure_is_finished_by_the_retry(): void
    {
        PaymentRequest::create(['student_id' => $this->student->id, 'package_id' => $this->package->id, 'amount' => 300, 'currency' => 'SAR', 'payment_method' => 'cash', 'status' => 'pending', 'period_month' => now()->format('Y-m'), 'submitted_at' => now(), 'idempotency_key' => 'desk-key-0001']);
        $this->as($this->staff('المالك', 'owner'));
        $this->pay()->assertOk()->assertJsonPath('data.payment_request.status', 'approved');
        $this->assertSame(1, Subscription::count());
    }

    public function test_a_pending_request_of_the_student_is_not_paid_twice(): void
    {
        PaymentRequest::create(['student_id' => $this->student->id, 'package_id' => $this->package->id, 'amount' => 300, 'currency' => 'SAR', 'payment_method' => 'instapay', 'status' => 'pending', 'period_month' => now('Asia/Riyadh')->format('Y-m'), 'submitted_at' => now()]);
        $this->as($this->staff('المالك', 'owner'));
        $this->pay()->assertStatus(409)->assertJsonPath('error.code', 'PAYMENT_ALREADY_PENDING');
        $this->pay(['package_id' => null])->assertStatus(422);
        $this->pay(['pay_in_instalments' => true, 'period_month' => '2027-05'])->assertStatus(409)->assertJsonPath('error.code', 'INSTALMENTS_NOT_OFFERED');
    }
}
