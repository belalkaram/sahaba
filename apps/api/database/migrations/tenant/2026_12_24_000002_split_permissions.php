<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * DAC-6: one permission per action. Every role keeps exactly what it could do before: who held an old permission gets
 * all the new ones made from it, with the same scope. `lms:sync-roles` (next deploy step) then sets the built-in roles.
 */
return new class extends Migration
{
    /** Replaced: the old name goes away. */
    private const REPLACED = [
        'tenant.settings' => ['settings.identity', 'settings.academic', 'settings.payment_methods', 'integrations.google', 'integrations.whatsapp', 'capacity.request', 'platform_plan.view', 'platform_plan.pay'],
        'roles.manage' => ['roles.create', 'roles.update', 'roles.delete', 'roles.assign'],
        'notifications.send' => ['announcements.view', 'announcements.create', 'announcements.withdraw'],
        'parents.manage' => ['parents.create', 'parents.update', 'parents.delete', 'parents.view'],
        'staff.manage' => ['staff.view', 'staff.create', 'staff.update'],
        'materials.manage' => ['materials.create', 'materials.delete'],
        'branches.manage' => ['branches.view', 'branches.create', 'branches.update', 'branches.delete'],
        'classrooms.manage' => ['classrooms.view', 'classrooms.create', 'classrooms.update', 'classrooms.delete'],
        'packages.manage' => ['packages.update', 'packages.delete'],
    ];

    /** Kept, with new permissions beside it. */
    private const EXTENDED = [
        'classes.update' => ['classes.delete'],
        'sessions.create' => ['schedules.create', 'schedules.update', 'schedules.delete'],
        'attendance.record' => ['attendance.delete'],
        'assignments.create' => ['assignments.delete', 'assignments.update'],
        'exams.create' => ['exams.delete', 'question_bank.view', 'question_bank.create', 'question_bank.update', 'question_bank.delete', 'exams.update', 'exams.publish'],
        'assignments.grade' => ['assignments.publish'],
    ];

    /** Nothing in the code ever asked for these. */
    private const REMOVED = ['users.create', 'students.delete', 'lessons.view', 'media.delete', 'progress.view', 'subscriptions.manage', 'credentials.issue', 'devices.replace', 'metrics.manage'];

    /** Had their own name but no effect; the action belonged to the permission they are now made from. */
    private const WAS_UNUSED = ['exams.update', 'exams.publish', 'assignments.update', 'assignments.publish'];

    private const RANK = ['self' => 1, 'linked' => 2, 'own' => 3, 'assigned' => 4, 'branch' => 5, 'tenant' => 6];

    public function up(): void
    {
        $db = DB::connection('tenant');
        $db->transaction(function () use ($db) {
            $permissions = $db->table('permissions')->get(['id', 'name', 'module'])->keyBy('name');
            if ($permissions->isEmpty()) {
                return; // a new tenant: the catalog is written after the migrations
            }
            $now = now();
            $ids = $permissions->map(fn ($p) => $p->id)->all();
            $new = [];
            foreach (self::REPLACED + self::EXTENDED as $old => $names) {
                foreach (isset($ids[$old]) ? $names : [] as $name) {
                    if (! isset($ids[$name])) {
                        $ids[$name] = (string) Str::uuid7();
                        $new[] = ['id' => $ids[$name], 'name' => $name, 'module' => $permissions[$old]->module, 'created_at' => $now, 'updated_at' => $now];
                    }
                }
            }
            $db->table('permissions')->insert($new);
            $db->table('role_permission')->whereIn('permission_id', array_values(array_intersect_key($ids, array_flip(self::WAS_UNUSED))))->delete();

            $byRole = [];
            foreach ($db->table('role_permission')->get(['role_id', 'permission_id', 'scope']) as $link) {
                $byRole[$link->role_id][$link->permission_id] = $link->scope ?? 'tenant';
            }
            $rows = [];
            foreach ($byRole as $roleId => $held) {
                $give = [];
                foreach (self::REPLACED + self::EXTENDED as $old => $names) {
                    $scope = isset($ids[$old]) ? ($held[$ids[$old]] ?? null) : null;
                    foreach ($scope === null ? [] : $names as $name) {
                        $before = $give[$ids[$name]] ?? $held[$ids[$name]] ?? null;
                        if ($before === null || self::RANK[$scope] > self::RANK[$before]) {
                            $give[$ids[$name]] = $scope;
                        }
                    }
                }
                foreach ($give as $permissionId => $scope) {
                    $rows[] = ['role_id' => $roleId, 'permission_id' => $permissionId, 'scope' => $scope, 'created_at' => $now, 'updated_at' => $now];
                }
            }
            foreach (array_chunk($rows, 500) as $chunk) {
                $db->table('role_permission')->upsert($chunk, ['role_id', 'permission_id'], ['scope', 'updated_at']);
            }

            $gone = array_values(array_intersect_key($ids, array_flip([...array_keys(self::REPLACED), ...self::REMOVED])));
            $db->table('role_permission')->whereIn('permission_id', $gone)->delete();
            $db->table('permissions')->whereIn('id', $gone)->delete();
        });
    }

    /** A role gets an old permission back only when it holds everything that was made from it, so nobody gains access. */
    public function down(): void
    {
        $db = DB::connection('tenant');
        $db->transaction(function () use ($db) {
            $ids = $db->table('permissions')->pluck('id', 'name')->all();
            $now = now();
            foreach (self::REPLACED as $old => $names) {
                if (array_diff_key(array_flip($names), $ids) !== []) {
                    continue;
                }
                $ids[$old] = (string) Str::uuid7();
                $module = $db->table('permissions')->where('name', $names[0])->value('module');
                $db->table('permissions')->insert(['id' => $ids[$old], 'name' => $old, 'module' => $module, 'created_at' => $now, 'updated_at' => $now]);
                $made = array_map(fn ($name) => $ids[$name], $names);
                $links = $db->table('role_permission')->whereIn('permission_id', $made)->get(['role_id', 'scope'])->groupBy('role_id');
                foreach ($links as $roleId => $held) {
                    if ($held->count() === count($names)) {
                        $scope = $held->pluck('scope')->sortBy(fn ($s) => self::RANK[$s])->first();
                        $db->table('role_permission')->insert(['role_id' => $roleId, 'permission_id' => $ids[$old], 'scope' => $scope, 'created_at' => $now, 'updated_at' => $now]);
                    }
                }
            }
            $added = array_diff([...array_merge(...array_values(self::REPLACED)), ...array_merge(...array_values(self::EXTENDED))], ['parents.view', ...self::WAS_UNUSED]);
            $drop = array_values(array_intersect_key($ids, array_flip($added)));
            $db->table('role_permission')->whereIn('permission_id', $drop)->delete();
            $db->table('permissions')->whereIn('id', $drop)->delete();
        });
    }
};
