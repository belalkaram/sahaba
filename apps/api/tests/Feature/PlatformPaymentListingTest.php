<?php

namespace Tests\Feature;

use App\Models\PaymentRequest;
use App\Models\PlatformRole;
use App\Models\PlatformUser;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Hash;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

/**
 * PERF-04: GET /platform/payments and /platform/payments/reports aggregate and page in SQL,
 * with the same response as before, across two tenant schemas.
 *
 * Dataset (newest first): A1 B1 A2 B2 A3 B3 A4.
 */
class PlatformPaymentListingTest extends TestCase
{
    use RefreshDatabase;

    private string $platformToken;

    private Tenant $alpha;

    private Tenant $beta;

    /** @var array<string, string> label => payment id */
    private array $ids = [];

    private ?string $alphaStudentId = null;

    private ?string $betaStudentId = null;

    protected function setUp(): void
    {
        parent::setUp();
        app(TenantDatabaseManager::class)->purgeConnection();
        Carbon::setTestNow('2026-12-10 12:00:00');

        $role = PlatformRole::firstOrCreate(['name' => 'platform_super_admin'], ['label' => 'Platform Super Admin']);
        $admin = PlatformUser::create([
            'name' => 'Super Admin',
            'email' => 'super@perf04.test',
            'password' => Hash::make('AdminSecret2026!'),
            'status' => 'active',
        ]);
        $admin->roles()->attach($role->id);
        $this->platformToken = $this->postJson('/api/v1/platform/auth/login', [
            'email' => 'super@perf04.test',
            'password' => 'AdminSecret2026!',
        ])->assertOk()->json('data.token');

        $run = uniqid();
        $this->alpha = $this->provisionTenant('alpha-'.$run, 'test_ppl_a_'.$run);
        $this->beta = $this->provisionTenant('beta-'.$run, 'test_ppl_b_'.$run);

        $this->onTenant($this->alpha, function () {
            $this->alphaStudentId = $this->student('Alpha Student', 'alpha-student@alpha.edu');
            $this->pay('A1', $this->alphaStudentId, 'pending', '100.00', '2026-11', 1, ['reference_code' => 'ref-a-1']);
            $this->pay('A2', $this->alphaStudentId, 'approved', '50.25', '2026-10', 3);
            $this->pay('A3', $this->alphaStudentId, 'rejected', '30.00', '2026-11', 5);
            $this->pay('A4', $this->alphaStudentId, 'approved', '20.10', null, 0, ['submitted_at' => '2026-09-15 08:00:00']);
        });

        $this->onTenant($this->beta, function () {
            $this->betaStudentId = $this->student('Beta Student', 'beta-student@beta.edu');
            $this->pay('B1', $this->betaStudentId, 'approved', '70.00', '2026-11', 2);
            $this->pay('B2', $this->betaStudentId, 'pending', '15.50', '2026-11', 4, ['sender_phone' => '0500123456']);
            $this->pay('B3', $this->betaStudentId, 'cancelled', '9.00', '2026-11', 6);
        });

        // The request switches tenants itself (TenantRunner), as in production.
        app(TenantContext::class)->clear();
        app(TenantDatabaseManager::class)->purgeConnection();
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        app(TenantDatabaseManager::class)->purgeConnection();
        parent::tearDown();
    }

    public function test_metrics_and_first_page_across_two_tenants(): void
    {
        $response = $this->list(['per_page' => 5])->assertOk();

        $response->assertJsonPath('data.metrics', [
            'total_requests' => 7,
            'pending_count' => 2,
            'approved_count' => 3,
            'rejected_count' => 1,
            'total_amount_collected' => 140.35,
        ])->assertJsonPath('data.pagination', [
            'current_page' => 1,
            'per_page' => 5,
            'total' => 7,
            'last_page' => 2,
        ]);

        $this->assertSame($this->labels(['A1', 'B1', 'A2', 'B2', 'A3']), $this->idsOf($response));

        // Row shape is unchanged: attributes, eager-loaded relations, tenant, proof_url.
        $first = $response->json('data.payment_requests.0');
        $this->assertSame($this->alpha->slug, $first['tenant']['slug']);
        $this->assertSame('100.00', $first['amount']);
        $this->assertSame('Alpha Student', $first['student']['user']['name']);
        $this->assertArrayHasKey('package', $first);
        $this->assertSame([], $first['review_logs']);
        $this->assertArrayHasKey('proof_url', $first);
        $this->assertSame($this->beta->slug, $response->json('data.payment_requests.1.tenant.slug'));
    }

    public function test_second_page_merges_tenants_correctly(): void
    {
        $response = $this->list(['per_page' => 5, 'page' => 2])->assertOk();

        $this->assertSame($this->labels(['B3', 'A4']), $this->idsOf($response));
        $response->assertJsonPath('data.pagination.current_page', 2)
            ->assertJsonPath('data.pagination.total', 7)
            ->assertJsonPath('data.payment_requests.0.tenant.slug', $this->beta->slug)
            ->assertJsonPath('data.payment_requests.1.tenant.slug', $this->alpha->slug);

        // A page past the end is empty but keeps the totals.
        $this->assertSame([], $this->idsOf($this->list(['per_page' => 5, 'page' => 3])));
    }

    public function test_filters_are_applied_and_metrics_ignore_them(): void
    {
        $pending = $this->list(['status' => 'pending']);
        $this->assertSame($this->labels(['A1', 'B2']), $this->idsOf($pending));
        $pending->assertJsonPath('data.metrics.total_requests', 2)
            ->assertJsonPath('data.metrics.pending_count', 2)
            ->assertJsonPath('data.metrics.approved_count', 3);

        $this->assertSame($this->labels(['A2']), $this->idsOf($this->list(['period_month' => '2026-10'])));
        $this->assertSame($this->labels(['A1']), $this->idsOf($this->list(['search' => 'ref-a'])));
        $this->assertSame($this->labels(['B2']), $this->idsOf($this->list(['search' => '0500123'])));
        $this->assertSame($this->labels(['B1', 'B2', 'B3']), $this->idsOf($this->list(['search' => 'beta-student@'])));
        $this->assertSame([], $this->idsOf($this->list(['search' => 'nobody-matches'])));
    }

    public function test_tenant_filter_queries_only_that_tenant(): void
    {
        $response = $this->list(['tenant_id' => $this->beta->id]);

        $this->assertSame($this->labels(['B1', 'B2', 'B3']), $this->idsOf($response));
        $response->assertJsonPath('data.metrics', [
            'total_requests' => 3,
            'pending_count' => 1,
            'approved_count' => 1,
            'rejected_count' => 0,
            'total_amount_collected' => 70,
        ]);
    }

    public function test_reports_aggregate_monthly_revenue_and_tenant_summaries(): void
    {
        $data = $this->withToken($this->platformToken)
            ->getJson('/api/v1/platform/payments/reports')
            ->assertOk()
            ->json('data');

        $this->assertEqualsCanonicalizing(['2026-09', '2026-10', '2026-11'], array_keys($data['monthly_revenue']));
        $this->assertEqualsWithDelta(20.10, $data['monthly_revenue']['2026-09'], 0.001);
        $this->assertEqualsWithDelta(50.25, $data['monthly_revenue']['2026-10'], 0.001);
        $this->assertEqualsWithDelta(70.00, $data['monthly_revenue']['2026-11'], 0.001);

        $tenants = collect($data['tenants'])->keyBy('tenant_slug');
        $this->assertSame(1, $tenants[$this->alpha->slug]['paid_students_count']);
        $this->assertSame(1, $tenants[$this->alpha->slug]['pending_requests_count']);
        $this->assertEqualsWithDelta(70.35, $tenants[$this->alpha->slug]['total_collected'], 0.001);
        $this->assertSame(1, $tenants[$this->beta->slug]['paid_students_count']);
        $this->assertSame(1, $tenants[$this->beta->slug]['pending_requests_count']);
        $this->assertEqualsWithDelta(70.00, $tenants[$this->beta->slug]['total_collected'], 0.001);
    }

    public function test_query_count_and_rows_read_do_not_grow_with_the_number_of_payments(): void
    {
        // Warm-up: the first authenticated call also stamps the token's last_used_at.
        $this->list()->assertOk();

        $listBefore = $this->countQueries(fn () => $this->list(['per_page' => 5, 'page' => 2])->assertOk());
        $reportsBefore = $this->countQueries(fn () => $this->withToken($this->platformToken)
            ->getJson('/api/v1/platform/payments/reports')->assertOk());

        foreach ([$this->alpha, $this->beta] as $tenant) {
            $studentId = $tenant->is($this->alpha) ? $this->alphaStudentId : $this->betaStudentId;
            $this->onTenant($tenant, function () use ($studentId) {
                for ($i = 0; $i < 40; $i++) {
                    $this->pay('bulk'.$i.uniqid(), $studentId, ['pending', 'approved', 'rejected'][$i % 3], '5.00', '2026-08', 10 + $i);
                }
            });
        }
        app(TenantContext::class)->clear();
        app(TenantDatabaseManager::class)->purgeConnection();

        $hydrated = 0;
        Event::listen('eloquent.retrieved: '.PaymentRequest::class, function () use (&$hydrated) {
            $hydrated++;
        });
        $listAfter = $this->countQueries(fn () => $this->list(['per_page' => 5, 'page' => 2])
            ->assertOk()->assertJsonPath('data.pagination.total', 87));
        // Rows read: at most page*per_page keys per tenant plus the page itself, not all 87.
        $this->assertLessThanOrEqual(2 * 10 + 5, $hydrated);
        $reportsAfter = $this->countQueries(fn () => $this->withToken($this->platformToken)
            ->getJson('/api/v1/platform/payments/reports')->assertOk());

        $this->assertSame($listBefore, $listAfter);
        $this->assertSame($reportsBefore, $reportsAfter);
        // Auth (3) + access rules (1) + tenants (2) + per tenant: 3 scan queries + up to 4 page queries.
        $this->assertLessThanOrEqual(6 + 2 * 7, $listAfter);
        // Auth (3) + access rules (1) + tenants (2) + 2 aggregates per tenant.
        $this->assertLessThanOrEqual(6 + 2 * 2, $reportsAfter);
    }

    private function list(array $query = []): TestResponse
    {
        return $this->withToken($this->platformToken)
            ->getJson('/api/v1/platform/payments?'.http_build_query($query));
    }

    private function idsOf(TestResponse $response): array
    {
        return array_column($response->json('data.payment_requests'), 'id');
    }

    private function labels(array $labels): array
    {
        return array_map(fn (string $label) => $this->ids[$label], $labels);
    }

    private function countQueries(callable $callback): int
    {
        $count = 0;
        DB::listen(function () use (&$count) {
            $count++;
        });
        $callback();

        return $count;
    }

    private function provisionTenant(string $slug, string $schema): Tenant
    {
        $tenant = Tenant::create([
            'name' => ucfirst(strtok($slug, '-')).' Academy',
            'slug' => $slug,
            'type' => 'organization',
            'organization_kind' => 'academy',
            'status' => 'active',
        ]);
        TenantDatabase::create(['tenant_id' => $tenant->id, 'connection_identifier' => $schema, 'status' => 'ready']);
        app(TenantDatabaseManager::class)->migrateTenant($tenant);

        return $tenant;
    }

    private function onTenant(Tenant $tenant, callable $callback): void
    {
        app(TenantContext::class)->setTenant($tenant);
        app(TenantDatabaseManager::class)->configureConnection($tenant);
        $callback();
    }

    private function student(string $name, string $email): string
    {
        $user = TenantUser::create([
            'name' => $name,
            'email' => $email,
            'password' => Hash::make('StudentSecret123!'),
            'type' => 'student',
            'status' => 'active',
        ]);

        return Student::create(['user_id' => $user->id, 'student_code' => 'STU-'.uniqid(), 'status' => 'active'])->id;
    }

    private function pay(string $label, string $studentId, string $status, string $amount, ?string $period, int $hoursAgo, array $extra = []): void
    {
        $this->ids[$label] = PaymentRequest::create(array_merge([
            'student_id' => $studentId,
            'period_month' => $period,
            'amount' => $amount,
            'currency' => 'SAR',
            'payment_method' => 'bank_transfer',
            'status' => $status,
            'submitted_at' => now()->subHours($hoursAgo),
        ], $extra))->id;
    }
}
