<?php

namespace App\Support\Authorization;

use App\Models\AttendanceRecord;
use App\Models\ClassSession;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Meeting;
use App\Models\OfflineAssessment;
use App\Models\PaymentRequest;
use App\Models\SchoolClass;
use App\Models\StaffAssignment;
use App\Models\Student;
use App\Models\TenantUser;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Collection;

/**
 * ScopeResolver (R1-A4)
 *
 * Enforces resource-level boundary scoping (self, linked, own, assigned, branch, tenant).
 * Queries are scoped to return ONLY entities within the user's highest resolved scope.
 */
class ScopeResolver
{
    /**
     * Resolve the effective permission scope for a user on a given permission.
     */
    public static function resolveScope(TenantUser $user, string $permission): ?string
    {
        return $user->permissionScope($permission);
    }

    /**
     * Scope a Students query according to user's permission scope.
     */
    public static function scopeStudents(Builder $query, TenantUser $user, string $permission): Builder
    {
        $scope = $user->permissionScope($permission);

        if ($scope === null) {
            return $query->whereRaw('1 = 0');
        }

        return match ($scope) {
            'tenant' => $query,

            'branch' => $query->whereHas('classes', function ($q) use ($user) {
                $q->whereIn('classes.branch_id', self::staffBranchIds($user));
            }),

            'assigned' => $query->where(function ($q) use ($user) {
                $staff = $user->staff;
                if (! $staff) {
                    $q->whereRaw('1 = 0');

                    return;
                }

                $assignedStudentIds = StaffAssignment::where('staff_id', $staff->id)
                    ->where('assignable_type', 'student')
                    ->pluck('assignable_id');

                $assignedClassIds = StaffAssignment::where('staff_id', $staff->id)
                    ->where('assignable_type', 'class')
                    ->pluck('assignable_id');

                $q->whereIn('id', $assignedStudentIds)
                    ->orWhereHas('classes', fn ($cq) => $cq->whereIn('classes.id', $assignedClassIds));
            }),

            'own' => $query->where(function ($q) use ($user) {
                $staff = $user->staff;
                if (! $staff) {
                    $q->whereRaw('1 = 0');

                    return;
                }

                $q->whereHas('classes', fn ($cq) => $cq->where('teacher_staff_id', $staff->id))
                    ->orWhereHas('enrollments.course', fn ($eq) => $eq->where('teacher_staff_id', $staff->id));
            }),

            'linked' => $query->where(function ($q) use ($user) {
                $parent = $user->parentProfile;
                if (! $parent) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $childIds = $parent->students()->pluck('students.id');
                $q->whereIn('id', $childIds);
            }),

            'self' => $query->where(function ($q) use ($user) {
                if ($user->student) {
                    $q->where('id', $user->student->id);
                } else {
                    $q->where('user_id', $user->id);
                }
            }),

            default => $query->whereRaw('1 = 0'),
        };
    }

    /**
     * Scope a Courses query according to user's permission scope.
     */
    public static function scopeCourses(Builder $query, TenantUser $user, string $permission): Builder
    {
        $scope = $user->permissionScope($permission);

        if ($scope === null) {
            return $query->whereRaw('1 = 0');
        }

        return match ($scope) {
            'tenant' => $query,

            'branch' => $query, // Courses are typically tenant-wide or assigned

            'assigned' => $query->where(function ($q) use ($user) {
                $staff = $user->staff;
                if (! $staff) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $assignedIds = StaffAssignment::where('staff_id', $staff->id)
                    ->where('assignable_type', 'course')
                    ->pluck('assignable_id');
                $q->whereIn('id', $assignedIds);
            }),

            'own' => $query->where(function ($q) use ($user) {
                $staff = $user->staff;
                if (! $staff) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $q->where('teacher_staff_id', $staff->id);
            }),

            'self' => $query->where(function ($q) use ($user) {
                $student = $user->student;
                if (! $student) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $enrolledCourseIds = Enrollment::where('student_id', $student->id)
                    ->where('status', 'active')
                    ->pluck('course_id');
                $q->whereIn('id', $enrolledCourseIds);
            }),

            'linked' => $query->where(function ($q) use ($user) {
                $parent = $user->parentProfile;
                if (! $parent) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $childIds = $parent->students()->pluck('students.id');
                $enrolledCourseIds = Enrollment::whereIn('student_id', $childIds)
                    ->where('status', 'active')
                    ->pluck('course_id');
                $q->whereIn('id', $enrolledCourseIds);
            }),

            default => $query->whereRaw('1 = 0'),
        };
    }

    /**
     * Scope a SchoolClasses query according to user's permission scope.
     */
    public static function scopeClasses(Builder $query, TenantUser $user, string $permission): Builder
    {
        $scope = $user->permissionScope($permission);

        if ($scope === null) {
            return $query->whereRaw('1 = 0');
        }

        return match ($scope) {
            'tenant' => $query,

            'branch' => $query->whereIn('branch_id', self::staffBranchIds($user)),

            'assigned' => $query->where(function ($q) use ($user) {
                $staff = $user->staff;
                if (! $staff) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $assignedIds = StaffAssignment::where('staff_id', $staff->id)
                    ->where('assignable_type', 'class')
                    ->pluck('assignable_id');
                $q->whereIn('id', $assignedIds);
            }),

            'own' => $query->where(function ($q) use ($user) {
                $staff = $user->staff;
                if (! $staff) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $q->where('teacher_staff_id', $staff->id);
            }),

            'self' => $query->whereHas('students', function ($q) use ($user) {
                $student = $user->student;
                if (! $student) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $q->where('students.id', $student->id);
            }),

            'linked' => $query->whereHas('students', function ($q) use ($user) {
                $parent = $user->parentProfile;
                if (! $parent) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $childIds = $parent->students()->pluck('students.id');
                $q->whereIn('students.id', $childIds);
            }),

            default => $query->whereRaw('1 = 0'),
        };
    }

    /**
     * Scope a Sessions query according to user's permission scope.
     */
    public static function scopeSessions(Builder $query, TenantUser $user, string $permission): Builder
    {
        return $query->whereIn(
            'class_id',
            self::scopeClasses(SchoolClass::query(), $user, $permission)->select('id')
        );
    }

    /**
     * Scope an AttendanceRecords query according to user's permission scope.
     */
    public static function scopeAttendanceRecords(Builder $query, TenantUser $user, string $permission): Builder
    {
        $scope = $user->permissionScope($permission);

        if ($scope === null) {
            return $query->whereRaw('1 = 0');
        }

        if ($scope === 'self' && $user->student) {
            return $query->where('student_id', $user->student->id);
        }

        if ($scope === 'linked' && $user->parentProfile) {
            $studentIds = $user->parentProfile->students()->pluck('students.id');

            return $query->whereIn('student_id', $studentIds);
        }

        return $query->whereIn(
            'session_id',
            self::scopeSessions(ClassSession::query(), $user, $permission)->select('id')
        );
    }

    /**
     * Scope a PaymentRequests query according to user's permission scope.
     */
    public static function scopePaymentRequests(Builder $query, TenantUser $user, string $permission): Builder
    {
        $scope = $user->permissionScope($permission);

        if ($scope === null) {
            return $query->whereRaw('1 = 0');
        }

        return match ($scope) {
            'tenant' => $query,

            'self' => $query->where(function ($q) use ($user) {
                $student = $user->student;
                if (! $student) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $q->where('student_id', $student->id);
            }),

            'linked' => $query->where(function ($q) use ($user) {
                $parent = $user->parentProfile;
                if (! $parent) {
                    $q->whereRaw('1 = 0');

                    return;
                }
                $childIds = $parent->students()->pluck('students.id');
                $q->whereIn('student_id', $childIds);
            }),

            default => $query->whereRaw('1 = 0'),
        };
    }

    /**
     * Throw 403 unless the user's scope for $permission covers $resource (R-AUD-1).
     *
     * The `tenant.can:` middleware only proves the permission exists; this proves the resource is in scope.
     *
     * @throws AuthorizationException
     */
    public static function authorize(TenantUser $user, string $permission, Model $resource, ?string $message = null): void
    {
        if (! self::canAccess($user, $permission, $resource)) {
            throw new AuthorizationException($message ?? 'هذا العنصر خارج نطاق صلاحياتك.');
        }
    }

    /**
     * Learner scopes (student / parent) never see other learners' data such as class rosters.
     */
    public static function isLearnerScope(?string $scope): bool
    {
        return in_array($scope, ['self', 'linked'], true);
    }

    /**
     * Branches the user reaches through any of $permissions: null means every branch (a `tenant` scope),
     * otherwise the ids of the branches the staff member is assigned to (`branch` scope). Other scopes reach none.
     *
     * @param  list<string>  $permissions
     * @return Collection<int, string>|null
     */
    public static function branchIdsFor(TenantUser $user, array $permissions): ?Collection
    {
        $ids = collect();
        foreach ($permissions as $permission) {
            $scope = $user->permissionScope($permission);
            if ($scope === 'tenant') {
                return null;
            }
            if ($scope === 'branch') {
                $ids = $ids->merge(self::staffBranchIds($user));
            }
        }

        return $ids->unique()->values();
    }

    /**
     * Accounts within the user's branches: staff who work there, students of its classes, and their parents.
     * A `tenant` scope on any of $permissions sees everyone; no permission sees nobody.
     *
     * @param  list<string>  $permissions
     */
    public static function scopeUsers(Builder $query, TenantUser $user, array $permissions): Builder
    {
        $ids = self::branchIdsFor($user, $permissions);

        return $ids === null ? $query : $query->where(fn ($q) => $q
            ->whereHas('staff.branches', fn ($b) => $b->whereIn('branches.id', $ids))
            ->orWhereHas('student.classes', fn ($c) => $c->whereIn('classes.branch_id', $ids))
            ->orWhereHas('parentProfile.students.classes', fn ($c) => $c->whereIn('classes.branch_id', $ids)));
    }

    /** @param  list<string>  $permissions */
    public static function scopeStaff(Builder $query, TenantUser $user, array $permissions): Builder
    {
        $ids = self::branchIdsFor($user, $permissions);

        return $ids === null ? $query : $query->whereHas('branches', fn ($b) => $b->whereIn('branches.id', $ids));
    }

    /** @param  list<string>  $permissions */
    public static function scopeParents(Builder $query, TenantUser $user, array $permissions): Builder
    {
        $ids = self::branchIdsFor($user, $permissions);

        return $ids === null ? $query : $query->whereHas('students.classes', fn ($c) => $c->whereIn('classes.branch_id', $ids));
    }

    /** @param  list<string>  $permissions */
    public static function canAccessBranch(TenantUser $user, array $permissions, ?string $branchId): bool
    {
        $ids = self::branchIdsFor($user, $permissions);

        return $ids === null || ($branchId !== null && $ids->contains($branchId));
    }

    /**
     * Throw 403 unless the branch is within the user's scope for one of $permissions.
     *
     * @param  list<string>  $permissions
     *
     * @throws AuthorizationException
     */
    public static function authorizeBranch(TenantUser $user, array $permissions, ?string $branchId): void
    {
        if (! self::canAccessBranch($user, $permissions, $branchId)) {
            throw new AuthorizationException('هذا الفرع خارج نطاق صلاحياتك.');
        }
    }

    /**
     * @return Collection<int, string>
     */
    private static function staffBranchIds(TenantUser $user): Collection
    {
        return $user->staff?->branches()->pluck('branches.id') ?? collect();
    }

    /**
     * Check if a user can access or mutate a specific model instance.
     */
    public static function canAccess(TenantUser $user, string $permission, Model $resource): bool
    {
        $scope = $user->permissionScope($permission);

        if ($scope === null) {
            return false;
        }

        if ($scope === 'tenant') {
            return true;
        }

        if ($resource instanceof Course) {
            return match ($scope) {
                'own' => $user->staff !== null && $resource->teacher_staff_id === $user->staff->id,
                // Courses are not tied to a branch: a branch scope sees every course (same as scopeCourses).
                'branch' => true,
                'assigned' => $user->staff !== null && StaffAssignment::where('staff_id', $user->staff->id)
                    ->where('assignable_type', 'course')
                    ->where('assignable_id', $resource->id)
                    ->exists(),
                'self' => $user->student !== null && Enrollment::where('student_id', $user->student->id)
                    ->where('course_id', $resource->id)
                    ->where('status', 'active')
                    ->exists(),
                'linked' => $user->parentProfile !== null && Enrollment::whereIn('student_id', $user->parentProfile->students()->pluck('students.id'))
                    ->where('course_id', $resource->id)
                    ->where('status', 'active')
                    ->exists(),
                default => false,
            };
        }

        if ($resource instanceof SchoolClass) {
            return match ($scope) {
                'own' => $user->staff !== null && $resource->teacher_staff_id === $user->staff->id,
                'assigned' => $user->staff !== null && StaffAssignment::where('staff_id', $user->staff->id)
                    ->where('assignable_type', 'class')
                    ->where('assignable_id', $resource->id)
                    ->exists(),
                'branch' => $resource->branch_id !== null
                    && self::staffBranchIds($user)->contains($resource->branch_id),
                'self' => $user->student !== null
                    && $resource->students()->where('students.id', $user->student->id)->exists(),
                'linked' => $user->parentProfile !== null
                    && $resource->students()->whereIn('students.id', $user->parentProfile->students()->pluck('students.id'))->exists(),
                default => false,
            };
        }

        if ($resource instanceof AttendanceRecord) {
            $session = $resource->session;

            return match ($scope) {
                'self' => $user->student !== null && $resource->student_id === $user->student->id,
                'linked' => $user->parentProfile?->students()->where('students.id', $resource->student_id)->exists() ?? false,
                default => $session ? self::canAccess($user, $permission, $session) : false,
            };
        }

        if ($resource instanceof ClassSession) {
            $class = $resource->schoolClass;

            return $class ? self::canAccess($user, $permission, $class) : false;
        }

        if ($resource instanceof Meeting) {
            // The host always reaches their own live; otherwise the live follows its course or class session.
            if (! self::isLearnerScope($scope) && $user->staff !== null && $resource->host_staff_id === $user->staff->id) {
                return true;
            }
            if ($resource->course_id !== null) {
                $course = $resource->course;

                return $course ? self::canAccess($user, $permission, $course) : false;
            }
            if ($resource->session_id !== null) {
                $session = $resource->session;

                return $session ? self::canAccess($user, $permission, $session) : false;
            }

            return false;
        }

        if ($resource instanceof OfflineAssessment) {
            $class = $resource->schoolClass;

            return $class ? self::canAccess($user, $permission, $class) : false;
        }

        if ($resource instanceof Student) {
            return self::scopeStudents(Student::query()->whereKey($resource->id), $user, $permission)->exists();
        }

        if ($resource instanceof PaymentRequest) {
            return match ($scope) {
                'self' => $resource->student_id === $user->student?->id,
                'linked' => $user->parentProfile?->students()->where('students.id', $resource->student_id)->exists() ?? false,
                default => false,
            };
        }

        return false;
    }
}
