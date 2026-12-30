<?php

namespace App\Domain\Platform\Services;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Role;
use App\Models\Tenant;
use App\Models\TenantUser;
use App\Support\Audit\AuditLogger;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use RuntimeException;
use Throwable;

/**
 * OD-70: the super admin empties an account, or removes it completely. Neither can be undone.
 *
 * Emptying keeps the account itself: name, code, branding, plan, invoices, services and the owners with their
 * passwords. The old schema is only set aside until the new one is ready, so a failure half-way puts it back.
 * Removing drops the data first and the account row last, so a failure can simply be repeated and the same code
 * can never open old data. The audit log always stays.
 */
class TenantRemovalService
{
    /** Control-plane rows that describe the people and activity inside the account. */
    private const ACTIVITY_TABLES = [
        'public_directory_entries', 'identity_links', 'student_identity_links', 'tenant_metric_snapshots',
        'platform_payment_reviews', 'platform_drive_reservations', 'support_exchange_codes',
    ];

    public function __construct(
        private readonly TenantDatabaseManager $databases,
        private readonly TenantContext $context,
        private readonly RoleSynchronizer $roles,
    ) {}

    /** @return array{files_deleted: bool} */
    public function wipeData(Tenant $tenant, ?string $actorId): array
    {
        return $this->alone($tenant, function () use ($tenant, $actorId) {
            $status = $tenant->status;
            // The account answers nobody while its data is being replaced.
            $tenant->update(['status' => 'suspended']);

            try {
                $this->replaceSchema($tenant);
                $this->deleteRows($tenant, self::ACTIVITY_TABLES);
            } finally {
                $tenant->update(['status' => $status]);
            }

            $files = $this->deleteFiles($tenant, keepAccountFiles: true);
            Cache::forget('public.stats');
            $this->audit('tenant.data_wiped', $tenant, $actorId, ['files_deleted' => $files]);

            return ['files_deleted' => $files];
        });
    }

    /** @return array{files_deleted: bool, drive_folders_left: int} */
    public function delete(Tenant $tenant, ?string $actorId): array
    {
        return $this->alone($tenant, function () use ($tenant, $actorId) {
            $tenant->update(['status' => 'suspended']);

            // What must stay known after the rows are gone.
            $driveFolders = DB::table('platform_drive_folders')->where('tenant_id', $tenant->id)->pluck('folder_id')->all();
            $record = [
                'type' => $tenant->type,
                'drive_folders' => $driveFolders,
                'invoices' => DB::table('platform_invoices')->where('tenant_id', $tenant->id)->count(),
            ];

            $this->databases->deleteDatabase($tenant);
            $this->databases->dropSchema($this->asideName($tenant));
            $this->databases->dropSchema($this->doneName($tenant));

            DB::transaction(function () use ($tenant) {
                $this->deleteRows($tenant, [...self::ACTIVITY_TABLES, 'platform_drive_folders']);
                foreach (['access_policies', 'access_policy_changes'] as $table) {
                    DB::table($table)->where('scope', 'tenant')->where('scope_key', $tenant->id)->delete();
                }
                $tenant->delete(); // the remaining control tables cascade
            });
            $this->context->clear();

            $files = $this->deleteFiles($tenant, keepAccountFiles: false);
            Cache::forget('public.stats');
            $this->audit('tenant.deleted', $tenant, $actorId, $record + ['files_deleted' => $files]);

            return ['files_deleted' => $files, 'drive_folders_left' => count($driveFolders)];
        });
    }

    private function replaceSchema(Tenant $tenant): void
    {
        $live = $this->databases->getSchemaName($tenant);
        $aside = $this->asideName($tenant);
        $done = $this->doneName($tenant);

        // Left by an attempt that was cut off: `done` was already replaced, `aside` is still the real data.
        $this->databases->dropSchema($done);
        if ($this->databases->schemaExists($aside)) {
            $this->databases->dropSchema($live);
            $this->databases->renameSchema($aside, $live);
        }

        $this->databases->configureConnection($tenant);
        $owners = $this->readOwners();
        $this->databases->renameSchema($live, $aside);

        try {
            $this->databases->migrateTenant($tenant);
            $this->databases->configureConnection($tenant);
            $this->context->setTenant($tenant);
            $this->roles->sync(config("tenant_profiles.types.{$tenant->type}.roles"), $tenant->type);
            $this->writeOwners($owners);
            $this->databases->renameSchema($aside, $done); // from here the new data is the account's data
        } catch (Throwable $e) {
            $this->databases->dropSchema($live);
            $this->databases->renameSchema($aside, $live);
            throw $e;
        } finally {
            $this->context->clear();
        }

        $this->databases->dropSchema($done);
    }

    /** @return list<array{user: array<string, mixed>, staff: ?array<string, mixed>, roles: list<string>}> */
    private function readOwners(): array
    {
        $db = DB::connection('tenant');

        return TenantUser::whereHas('roles', fn ($q) => $q->where('name', 'owner'))->with('roles')->get()
            ->map(function (TenantUser $owner) use ($db) {
                $staff = $db->table('staff')->where('user_id', $owner->id)->first();

                return [
                    'user' => (array) $db->table('tenant_users')->where('id', $owner->id)->first(),
                    'staff' => $staff === null ? null : (array) $staff,
                    'roles' => $owner->roles->pluck('name')->all(),
                ];
            })->values()->all();
    }

    private function writeOwners(array $owners): void
    {
        $db = DB::connection('tenant');
        foreach ($owners as $owner) {
            $db->table('tenant_users')->insert($owner['user']); // the password hash travels as it is
            if ($owner['staff'] !== null) {
                // Its photo is deleted with the other files.
                $db->table('staff')->insert(array_key_exists('photo_path', $owner['staff']) ? ['photo_path' => null] + $owner['staff'] : $owner['staff']);
            }
            TenantUser::findOrFail($owner['user']['id'])->roles()->attach(Role::whereIn('name', $owner['roles'])->pluck('id'));
        }
    }

    private function deleteRows(Tenant $tenant, array $tables): void
    {
        foreach ($tables as $table) {
            DB::table($table)->where('tenant_id', $tenant->id)->delete();
        }
    }

    /** Files go last and never undo the rest: the result says when some could not be deleted. */
    private function deleteFiles(Tenant $tenant, bool $keepAccountFiles): bool
    {
        // An old account code could hold anything; never build a path to delete from an unexpected one.
        if (! preg_match('/^[a-z0-9][a-z0-9_-]*$/', $tenant->slug)) {
            return false;
        }
        $root = 'tenants/'.$tenant->slug;
        $folders = ['reports/'.$tenant->id, 'imports/'.$tenant->id];
        $disk = Storage::disk('local');

        try {
            if ($keepAccountFiles) {
                foreach ([...$disk->directories($root), ...$disk->directories($root.'/images')] as $folder) {
                    if (! in_array($folder, [$root.'/images', $root.'/images/logo'], true)) {
                        $folders[] = $folder;
                    }
                }
            } else {
                array_push($folders, $root, 'capacity-proofs/'.$tenant->id, 'platform-invoice-proofs/'.$tenant->id);
            }

            $deleted = true;
            foreach ($folders as $folder) {
                $deleted = (! $disk->directoryExists($folder) || $disk->deleteDirectory($folder)) && $deleted;
            }

            return $deleted;
        } catch (Throwable $e) {
            Log::warning('Tenant files were not fully deleted', ['tenant_id' => $tenant->id, 'exception' => $e::class]);

            return false;
        }
    }

    private function audit(string $action, Tenant $tenant, ?string $actorId, array $payload): void
    {
        AuditLogger::log(
            action: $action,
            tenantId: $tenant->id,
            entityType: 'Tenant',
            entityId: $tenant->id,
            payload: ['name' => $tenant->name, 'slug' => $tenant->slug] + $payload,
            actorType: 'platform_user',
            actorId: $actorId,
        );
    }

    /** One removal at a time per account; Postgres releases the lock by itself if the process dies. */
    private function alone(Tenant $tenant, callable $work): array
    {
        $key = 'tenant-removal:'.$tenant->id;
        if (! DB::selectOne('select pg_try_advisory_lock(hashtext(?)) as ok', [$key])->ok) {
            throw new RuntimeException('Another removal of this tenant is still running.');
        }
        try {
            return $work();
        } finally {
            DB::statement('select pg_advisory_unlock(hashtext(?))', [$key]);
        }
    }

    private function asideName(Tenant $tenant): string
    {
        return '_aside_'.str_replace('-', '', $tenant->id);
    }

    private function doneName(Tenant $tenant): string
    {
        return '_done_'.str_replace('-', '', $tenant->id);
    }
}
