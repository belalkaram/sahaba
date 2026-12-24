<?php

namespace App\Domain\Authorization\Services;

use App\Domain\Access\AccessPayload;
use App\Domain\Attendance\Services\ExamAttendanceGate;
use App\Models\Student;
use App\Models\Tenant;
use App\Models\TenantToken;
use App\Models\TenantUser;
use App\Tenancy\TenantProfile;
use Illuminate\Support\Str;

/**
 * AuthPayloadBuilder (R1-A6)
 *
 * Implements the canonical auth payload contract per `03-target-access-model.md` §7:
 *  - user (id, name, email, phone, status)
 *  - persona ('staff' | 'student' | 'parent')
 *  - profiles (student, staff with branch_ids, parent)
 *  - roles ([{ name, label }])
 *  - permissions (map of permission_name => scope)
 *  - tenant (id, slug, name, modules: active_keys, auth_mode, branding)
 *  - experience ('admin' | 'staff' | 'student' | 'parent')
 *  - support_session ({ id, expires_at } | null)
 */
class AuthPayloadBuilder
{
    /**
     * Build the canonical auth session payload for a given user, tenant, and optional token.
     *
     * @return array<string, mixed>
     */
    public static function build(
        TenantUser $user,
        Tenant $tenant,
        ?TenantToken $token = null
    ): array {
        $user->loadMissing([
            'roles.permissions',
            'student',
            'staff.branches',
            'parentProfile',
        ]);

        // 1. User
        $userData = [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'type' => $user->type,
            'status' => $user->status,
            'roles' => $user->roles->pluck('name')->values()->all(),
        ];

        // 2. Persona
        $persona = 'staff';
        if ($user->student) {
            $persona = 'student';
        } elseif ($user->parentProfile) {
            $persona = 'parent';
        }

        // 3. Profiles
        $profiles = [
            'student' => $user->student ? [
                'id' => $user->student->id,
                'student_code' => $user->student->student_code,
                'grade_level' => $user->student->grade_level,
                'study_mode' => self::studyMode($user->student),
            ] : null,
            'staff' => $user->staff ? [
                'id' => $user->staff->id,
                'staff_type' => $user->staff->staff_type,
                'branch_ids' => $user->staff->branches ? $user->staff->branches->pluck('id')->values()->all() : [],
            ] : null,
            'parent' => $user->parentProfile ? [
                'id' => $user->parentProfile->id,
            ] : null,
        ];

        // 4. Roles
        $roles = $user->roles->map(fn ($r) => [
            'name' => $r->name,
            'label' => $r->label ?? $r->name,
        ])->values()->all();

        // 5. Effective Permissions with Scopes
        $permissions = $user->getPermissionsWithScope();

        // 6. Tenant info & enabled modules
        $allModules = array_keys(config('authorization.modules', []));
        $activeModules = array_values(array_filter($allModules, fn ($key) => $tenant->hasFeature($key)));

        $tenantData = [
            'id' => $tenant->id,
            'slug' => $tenant->slug,
            'name' => $tenant->name,
            'type' => $tenant->type,
            'organization_kind' => $tenant->organization_kind,
            'city' => $tenant->city,
            'services' => $tenant->services(),
            'modules' => $activeModules,
            'auth_mode' => $tenant->auth_mode ?? 'hybrid',
            // OD-35: shown to students/parents so the UI states the academy's own rule (null = no rule).
            'min_attendance_for_exams' => app(ExamAttendanceGate::class)->minimum(),
            // ADR-012: what the tenant type implies for forms and labels (parent required, learner profile).
            'profile' => TenantProfile::forTenant($tenant),
            'branding' => [
                'logo_url' => $tenant->logo_url ?? null,
                'primary_color' => $tenant->primary_color ?? '#0C7F6D',
            ],
        ];

        // 7. Experience determination
        if ($persona === 'student') {
            $experience = 'student';
        } elseif ($persona === 'parent') {
            $experience = 'parent';
        } else {
            // F4 / G-4 (owner decision 2026-12-02): the institution portal is for tenant-wide
            // administration. Admin permissions limited to a branch (branch_manager, or a custom role
            // scoped the same way) open the staff portal, whose pages already follow their scope.
            $hasAdminPerms = false;
            foreach ($permissions as $perm => $scope) {
                if ($scope !== 'tenant') {
                    continue;
                }
                if (
                    // `settings.` to `platform_plan.` are what `tenant.settings` was split into (DAC-6).
                    Str::startsWith($perm, ['users.', 'roles.', 'tenant.', 'audit.', 'settings.', 'integrations.', 'capacity.', 'platform_plan.'])
                ) {
                    $hasAdminPerms = true;
                    break;
                }
            }

            if ($hasAdminPerms || $user->roles->contains('name', 'owner')) {
                $experience = 'admin';
            } else {
                $experience = 'staff';
            }
        }

        // 8. Support Session
        $supportSession = null;
        if ($token && $token->name === 'support_token') {
            $supportSession = [
                'id' => $token->id,
                'expires_at' => $token->expires_at?->toIso8601String(),
            ];
        }

        // Backward compatibility legacy profile
        $legacyProfile = null;
        if ($user->student) {
            $legacyProfile = [
                'type' => 'student',
                'student_code' => $user->student->student_code,
                'grade_level' => $user->student->grade_level,
                'global_identity_id' => $user->student->global_identity_id,
            ];
        } elseif ($user->staff) {
            $legacyProfile = [
                'type' => 'staff',
                'staff_type' => $user->staff->staff_type,
            ];
        } elseif ($user->parentProfile) {
            $legacyProfile = [
                'type' => 'parent',
            ];
        }

        return [
            // Target Access Model (03-target-access-model.md §7)
            'user' => $userData,
            'persona' => $persona,
            'profiles' => $profiles,
            'roles' => $roles,
            'permissions' => $permissions,
            'tenant' => $tenantData,
            'experience' => $experience,
            // DAC-3: closed and hidden pages, names and order; `version` is also in the X-Access-Version header.
            'access' => AccessPayload::for($user, $tenant),
            'support_session' => $supportSession,

            // Backward compatibility aliases
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'type' => $user->type,
            'status' => $user->status,
            'profile' => $legacyProfile,
        ];
    }

    /**
     * OD-32 / G-12: 'offline' when every active enrollment is offline (the account is follow-up only),
     * 'online' when none is, otherwise 'both'. No active enrollment hides nothing.
     */
    private static function studyMode(Student $student): string
    {
        $modes = $student->enrollments()->where('status', 'active')->pluck('mode')->unique()->values()->all();
        if ($modes === []) {
            return 'both';
        }
        if ($modes === ['offline']) {
            return 'offline';
        }

        return $modes === ['online'] ? 'online' : 'both';
    }
}
