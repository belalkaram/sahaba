<?php

namespace Tests\Feature\Concerns;

use App\Domain\Authorization\Services\RoleSynchronizer;
use App\Models\Role;
use App\Models\Staff;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantDatabase;
use App\Models\TenantFeature;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantContext;
use App\Tenancy\TenantDatabaseManager;
use Illuminate\Support\Str;

/** One academy with the real catalog roles; people are created through their role. */
trait MakesAcademy
{
    protected Tenant $academy;

    protected function makeAcademy(string $slug, string $type = 'organization'): Tenant
    {
        app(TenantDatabaseManager::class)->purgeConnection();
        $this->academy = Tenant::create(['name' => 'أكاديمية الاختبار', 'slug' => $slug, 'type' => $type, 'status' => 'active', 'accepts_registrations' => true]);
        TenantDatabase::create(['tenant_id' => $this->academy->id, 'connection_identifier' => str_replace('-', '_', $slug).'_'.uniqid(), 'status' => 'ready']);
        foreach (['online', 'offline', 'assessment', 'billing', 'analytics'] as $module) {
            TenantFeature::create(['tenant_id' => $this->academy->id, 'feature_key' => $module, 'enabled' => true]);
        }
        app(TenantDatabaseManager::class)->migrateTenant($this->academy);
        app(TenantDatabaseManager::class)->configureConnection($this->academy);
        app(TenantContext::class)->setTenant($this->academy);
        app(RoleSynchronizer::class)->sync(tenantType: $type);

        return $this->academy;
    }

    protected function person(string $name, string $type, string $role): TenantUser
    {
        $user = TenantUser::create(['name' => $name, 'email' => Str::random(8).'@academy.test', 'password' => 'secret123', 'type' => $type, 'status' => 'active']);
        $user->roles()->attach(Role::where('name', $role)->firstOrFail()->id);

        return $user;
    }

    protected function staff(string $name, string $role): Staff
    {
        return Staff::create(['user_id' => $this->person($name, 'staff', $role)->id, 'staff_type' => in_array($role, ['teacher', 'assistant'], true) ? $role : 'admin', 'status' => 'active']);
    }

    protected function student(string $name): Student
    {
        return Student::create(['user_id' => $this->person($name, 'student', 'student')->id, 'student_code' => 'STU-'.Str::random(6), 'status' => 'active']);
    }

    protected function as(Staff|Student|TenantUser $who): static
    {
        $user = $who instanceof TenantUser ? $who : $who->user;
        $this->app['auth']->forgetGuards();

        return $this->withHeaders(['X-Tenant-Slug' => $this->academy->slug, 'Authorization' => 'Bearer '.TenantToken::createTokenFor($user)['plainTextToken']]);
    }
}
