<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * OD-62: deciding on registration requests is its own permission. A role that could do it through `students.create` for
 * the whole academy keeps it. The built-in roles are set by `lms:sync-roles`, the next deploy step.
 */
return new class extends Migration
{
    public function up(): void
    {
        $db = DB::connection('tenant');
        $source = $db->table('permissions')->where('name', 'students.create')->first(['id', 'module']);
        if (! $source) {
            return; // a new tenant: the catalog is written after the migrations
        }
        $now = now();
        $id = $db->table('permissions')->where('name', 'registrations.review')->value('id');
        if (! $id) {
            $id = (string) Str::uuid7();
            $db->table('permissions')->insert(['id' => $id, 'name' => 'registrations.review', 'module' => $source->module, 'created_at' => $now, 'updated_at' => $now]);
        }
        $rows = $db->table('role_permission')->where('permission_id', $source->id)->where('scope', 'tenant')->pluck('role_id')
            ->map(fn ($role) => ['role_id' => $role, 'permission_id' => $id, 'scope' => 'tenant', 'created_at' => $now, 'updated_at' => $now])->all();
        $db->table('role_permission')->insertOrIgnore($rows);
    }

    public function down(): void
    {
        $db = DB::connection('tenant');
        $ids = $db->table('permissions')->where('name', 'registrations.review')->pluck('id');
        $db->table('role_permission')->whereIn('permission_id', $ids)->delete();
        $db->table('permissions')->whereIn('id', $ids)->delete();
    }
};
