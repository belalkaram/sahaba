<?php

namespace App\Domain\Access;

use App\Models\AccessPolicy;
use App\Models\ExamAttempt;
use App\Models\Instalment;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Support\Facades\DB;

/**
 * DAC-4: what a change does to people, in the terms the super admin reads before applying it. Counts are taken only
 * here, never on a normal request; for the platform and a type they come from the hourly snapshots.
 */
class AccessImpact
{
    public function __construct(private readonly TenantDatabaseManager $databases) {}

    /** @return array<string, mixed> */
    public function between(AccessResolver $was, AccessResolver $now, array $before, array $after, string $scope, string $key, ?Tenant $tenant): array
    {
        $closes = $opens = $weakened = $stillClosed = [];
        foreach (AccessRegistry::pages() as $page => $definition) {
            $old = $was->state($page);
            $new = $now->state($page);
            $row = ['key' => $page, 'label' => $definition['label'], 'portals' => $definition['portals']];
            if ($old['open'] && ! $new['open']) {
                $closes[] = $row + ['reason' => $new['reason'], 'by' => $new['by'], 'by_label' => $this->label($new['by'])];
            } elseif (! $old['open'] && $new['open']) {
                $opens[] = $row;
            } elseif (! $new['open'] && ($after['pages'][$page]['state'] ?? null) === 'open' && ($before['pages'][$page] ?? null) !== ($after['pages'][$page] ?? null)) {
                $stillClosed[] = $row + ['reason' => $new['reason'], 'by' => $new['by'], 'by_label' => $this->label($new['by'])];
            }
        }
        $closing = array_column($closes, 'key');
        foreach (AccessRegistry::pages() as $page => $definition) {
            $lost = array_values(array_intersect($definition['enhances'] ?? [], $closing));
            if ($lost !== [] && $now->isOpen($page)) {
                $weakened[] = ['key' => $page, 'label' => $definition['label'], 'portals' => $definition['portals'], 'loses' => array_map(fn ($k) => $this->label($k), $lost)];
            }
        }

        $modulesOff = $this->modulesOff($before, $after);

        return [
            'closes' => $closes,
            'opens' => $opens,
            'weakened' => $weakened,
            'still_closed' => $stillClosed,
            'modules_off' => $modulesOff,
            'permissions_closed' => array_values(array_diff($this->closedKeys($after['permissions']), $this->closedKeys($before['permissions']))),
            'permissions_opened' => array_values(array_diff($this->closedKeys($before['permissions']), $this->closedKeys($after['permissions']))),
            'audience' => $tenant ? $this->tenantAudience($tenant, $closing) : $this->platformAudience($scope, $key),
            'warnings' => $this->warnings($modulesOff),
        ];
    }

    private function label(?string $key): ?string
    {
        return $key === null ? null : (AccessRegistry::page($key)['label'] ?? config("authorization.modules.{$key}.label", $key));
    }

    /** @return list<string> */
    private function closedKeys(array $rules): array
    {
        return array_keys(array_filter($rules, fn ($rule) => ($rule['state'] ?? null) === 'closed'));
    }

    /** @return list<string> */
    private function modulesOff(array $before, array $after): array
    {
        $tenant = array_keys(array_filter($before['tenant_modules'], fn ($on, $m) => $on && ! ($after['tenant_modules'][$m] ?? false), ARRAY_FILTER_USE_BOTH));

        return array_values(array_unique([...$tenant, ...array_diff($this->closedKeys($after['modules']), $this->closedKeys($before['modules']))]));
    }

    /** @return list<string> */
    private function warnings(array $modulesOff): array
    {
        $texts = [
            'billing' => 'الطلاب لن يقدروا يشتروا أو يدفعوا. تذكيرات الأقساط والإيقاف التلقائي يتوقفان، وعند الفتح يرجع حساب المتأخرات.',
            'offline' => 'شرط الحد الأدنى للحضور يتوقف مع القفل، فلا يُمنع طالب من اختباره بأرقام قديمة.',
            'assessment' => 'الطالب الذي بدأ اختباراً يكمله حتى التسليم. لا أحد يبدأ اختباراً جديداً.',
            'credentials' => 'لن تُصدر أكواد جديدة. تأكد أن الطلاب يعرفون كلمات المرور.',
            'parents' => 'أولياء الأمور لن يقدروا يدخلوا، لكن الرسائل تصلهم كالعادة.',
        ];

        return array_values(array_intersect_key($texts, array_flip($modulesOff)));
    }

    /** @return array<string, int|null> */
    private function tenantAudience(Tenant $tenant, array $closing): array
    {
        return rescue(function () use ($tenant, $closing) {
            $this->databases->configureConnection($tenant);
            $types = TenantUser::where('status', 'active')->selectRaw('type, count(*) as total')->groupBy('type')->pluck('total', 'type');
            $has = fn (string $prefix) => array_filter($closing, fn ($k) => str_starts_with($k, $prefix)) !== [];

            return [
                'tenants' => 1,
                'students' => (int) ($types['student'] ?? 0),
                'staff' => (int) ($types['staff'] ?? 0),
                'parents' => (int) ($types['parent'] ?? 0),
                'open_attempts' => $has('student.exams') ? ExamAttempt::where('status', 'in_progress')->where('expires_at', '>', now())->count() : 0,
                'open_instalments' => $has('student.instalments') ? Instalment::where('status', 'pending')->count() : 0,
            ];
        }, ['tenants' => 1, 'students' => null, 'staff' => null, 'parents' => null, 'open_attempts' => null, 'open_instalments' => null]);
    }

    /** @return array<string, int|null> */
    private function platformAudience(string $scope, string $key): array
    {
        $row = DB::table('tenants')->leftJoin('tenant_metric_snapshots as m', 'm.tenant_id', '=', 'tenants.id')
            ->where('tenants.status', 'active')
            ->when($scope === AccessPolicy::TYPE, fn ($q) => $q->where('tenants.type', $key))
            ->selectRaw('count(*) as tenants, sum(m.students_count) as students, sum(m.staff_count) as staff')->first();

        // From the last metrics snapshot, not by opening every tenant's schema; null (not 0) when none was taken yet.
        $sum = fn ($value) => $value === null ? null : (int) $value;

        return ['tenants' => (int) $row->tenants, 'students' => $sum($row->students), 'staff' => $sum($row->staff), 'parents' => null, 'open_attempts' => null, 'open_instalments' => null];
    }
}
