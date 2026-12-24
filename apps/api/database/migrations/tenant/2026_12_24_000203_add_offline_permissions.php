<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * New permissions for academies that already exist: reopening a session, recording cash at the desk, and paper tests for
 * the academic assistant. Only the built-in roles receive them; custom roles are left to the academy.
 * `lms:sync-roles` (next deploy step) then applies the super admin's role templates on top.
 */
return new class extends Migration
{
    /** permission => [module, role => scope] */
    private const GRANTS = [
        'sessions.reopen' => ['offline', ['owner' => 'tenant', 'center_admin' => 'tenant', 'branch_manager' => 'branch', 'teacher' => 'own']],
        'payments.record_cash' => ['billing', ['owner' => 'tenant', 'center_admin' => 'tenant', 'finance' => 'tenant']],
        'offline_assessments.manage' => ['offline', ['assistant' => 'assigned']],
    ];

    public function up(): void
    {
        $db = DB::connection('tenant');
        $db->transaction(function () use ($db) {
            if (! $db->table('permissions')->exists()) {
                return; // a new tenant: the catalog is written after the migrations
            }
            $now = now();
            $roles = $db->table('roles')->where('is_system', true)->pluck('id', 'name');
            foreach (self::GRANTS as $name => [$module, $grants]) {
                $id = $db->table('permissions')->where('name', $name)->value('id');
                if ($id === null) {
                    $id = (string) Str::uuid7();
                    $db->table('permissions')->insert(['id' => $id, 'name' => $name, 'module' => $module, 'created_at' => $now, 'updated_at' => $now]);
                }
                foreach ($grants as $role => $scope) {
                    if (isset($roles[$role])) {
                        $db->table('role_permission')->insertOrIgnore(['role_id' => $roles[$role], 'permission_id' => $id, 'scope' => $scope, 'created_at' => $now, 'updated_at' => $now]);
                    }
                }
            }
        });
    }

    public function down(): void
    {
        $db = DB::connection('tenant');
        $db->transaction(function () use ($db) {
            $gone = $db->table('permissions')->whereIn('name', ['sessions.reopen', 'payments.record_cash'])->pluck('id');
            $db->table('role_permission')->whereIn('permission_id', $gone)->delete();
            $db->table('permissions')->whereIn('id', $gone)->delete();
            $assistant = $db->table('roles')->where('name', 'assistant')->value('id');
            $manage = $db->table('permissions')->where('name', 'offline_assessments.manage')->value('id');
            $db->table('role_permission')->where('role_id', $assistant)->where('permission_id', $manage)->delete();
        });
    }
};
