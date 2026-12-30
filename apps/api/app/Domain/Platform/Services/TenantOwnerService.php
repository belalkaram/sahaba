<?php

namespace App\Domain\Platform\Services;

use App\Domain\Identity\Services\SessionRevoker;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantRunner;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** The owner accounts of a tenant, as the platform sees them: who can sign in, and a way back in when they cannot. */
class TenantOwnerService
{
    /** What an account holds, shown before anything is deleted. */
    private const COUNTED = ['students' => 'students', 'staff' => 'staff', 'parents' => 'parents', 'courses' => 'courses', 'payments' => 'payment_requests'];

    public function __construct(
        private readonly TenantRunner $runner,
        private readonly SessionRevoker $sessions,
        private readonly TenantLandingService $landing,
    ) {}

    /** @return array{owners: list<array<string, mixed>>, counts: array<string, int>} */
    public function overview(Tenant $tenant): array
    {
        return $this->runner->run($tenant, fn () => [
            'owners' => $this->owners()->orderBy('created_at')->get()->map($this->present(...))->all(),
            'counts' => array_map(fn (string $table) => DB::connection('tenant')->table($table)->count(), self::COUNTED),
        ]);
    }

    /** @param array{name: string, email: string, password: string} $data */
    public function create(Tenant $tenant, array $data, ?string $actorId): array
    {
        return $this->runner->run($tenant, function () use ($tenant, $data, $actorId) {
            $data['email'] = $this->freeEmail($data['email']);
            $owner = DB::connection('tenant')->transaction(function () use ($tenant, $data) {
                $owner = TenantUser::create($data + ['type' => 'staff', 'status' => 'active']);
                Staff::create(['user_id' => $owner->id, 'staff_type' => $tenant->type === 'organization' ? 'admin' : 'teacher', 'status' => 'active']);
                $owner->roles()->attach(Role::where('name', 'owner')->firstOrFail()->id);

                return $owner;
            });
            $this->audit('tenant.owner_created', $tenant, $owner, ['email' => $owner->email], $actorId);

            return $this->present($owner);
        });
    }

    /** @param array{name?: string, email?: string, password?: ?string, status?: string} $data */
    public function update(Tenant $tenant, string $ownerId, array $data, ?string $actorId): array
    {
        $oldEmail = null;
        $result = $this->runner->run($tenant, function () use ($tenant, $ownerId, $data, $actorId, &$oldEmail) {
            $owner = $this->owners()->findOrFail($ownerId);
            $oldEmail = $owner->email;
            if (isset($data['email'])) {
                $data['email'] = $this->freeEmail($data['email'], $owner->id);
            }
            $data = array_filter($data, fn ($value) => $value !== null && $value !== '');
            $owner->fill($data);
            $changed = array_keys($owner->getDirty());
            $owner->save();

            // Whoever was signed in with the old email or password signs in again.
            if (array_intersect($changed, ['email', 'password'])) {
                $this->sessions->revokeFor($owner);
            }
            $this->audit('tenant.owner_updated', $tenant, $owner, ['email' => $owner->email, 'changed' => $changed], $actorId);

            return $this->present($owner);
        });

        // OD-74: a public contact email that was the owner's follows the owner's new one.
        $current = $this->landing->platformContact($tenant)['email'];
        if ($oldEmail && $current && $result['email'] !== $oldEmail && strcasecmp($current, $oldEmail) === 0) {
            $this->landing->setContact($tenant, ['email' => $result['email']]);
        }

        return $result;
    }

    private function owners()
    {
        return TenantUser::whereHas('roles', fn ($q) => $q->where('name', 'owner'));
    }

    private function freeEmail(string $email, ?string $exceptId = null): string
    {
        $email = mb_strtolower(trim($email));
        $taken = TenantUser::whereRaw('lower(email) = ?', [$email])->when($exceptId, fn ($q) => $q->whereKeyNot($exceptId))->exists();
        if ($taken) {
            throw ValidationException::withMessages(['email' => ['هذا البريد مستخدم لشخص آخر في نفس المؤسسة.']]);
        }

        return $email;
    }

    private function present(TenantUser $owner): array
    {
        return ['id' => $owner->id, 'name' => $owner->name, 'email' => $owner->email, 'phone' => $owner->phone, 'status' => $owner->status];
    }

    private function audit(string $action, Tenant $tenant, TenantUser $owner, array $payload, ?string $actorId): void
    {
        AuditLogger::log(action: $action, tenantId: $tenant->id, entityType: 'TenantUser', entityId: $owner->id, payload: $payload, actorType: 'platform_user', actorId: $actorId);
    }
}
