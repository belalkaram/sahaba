<?php

use App\Models\PlatformRole;
use App\Models\PlatformUser;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // null = the list in config/platform_authorization.php
        Schema::table('platform_roles', fn (Blueprint $table) => $table->jsonb('permissions')->nullable());

        // Until now any active platform account could do everything. If nobody holds the super admin role yet, the
        // accounts without a role keep that access, so nobody is locked out of the console by this release.
        $holders = DB::table('platform_user_roles')->join('platform_roles', 'platform_roles.id', '=', 'platform_user_roles.role_id')
            ->whereIn('platform_roles.name', ['super_admin', 'platform_super_admin'])->exists();
        if (! $holders) {
            $users = PlatformUser::where('status', 'active')->whereDoesntHave('roles')->get();
            $role = $users->isEmpty() ? null : PlatformRole::firstOrCreate(['name' => 'super_admin'], ['label' => 'مدير المنصة العام']);
            $users->each(fn (PlatformUser $user) => $user->roles()->attach($role->id));
        }
    }

    public function down(): void
    {
        Schema::table('platform_roles', fn (Blueprint $table) => $table->dropColumn('permissions'));
    }
};
