<?php

namespace App\Models;

use DomainException;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SchoolClass extends TenantModel
{
    protected $table = 'classes';

    protected $fillable = [
        'teacher_staff_id',
        'course_id',
        'branch_id',
        'name',
        'code',
        'status',
        'capacity',
    ];

    protected $casts = ['capacity' => 'integer'];

    /** Deleting a class would cascade to its sessions and attendance: a class with history is archived instead. */
    protected static function booted(): void
    {
        static::deleting(function (self $class) {
            if ($class->hasHistory()) {
                throw new DomainException('CLASS_HAS_HISTORY');
            }
        });
    }

    public function hasHistory(): bool
    {
        return $this->sessions()->exists() || $this->offlineAssessments()->exists();
    }

    /** The subject this class studies. */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class, 'course_id');
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'branch_id');
    }

    public function teacher(): BelongsTo
    {
        return $this->belongsTo(Staff::class, 'teacher_staff_id');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(ClassSession::class, 'class_id');
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(ClassSchedule::class, 'class_id');
    }

    public function offlineAssessments(): HasMany
    {
        return $this->hasMany(OfflineAssessment::class, 'class_id');
    }

    public function students(): BelongsToMany
    {
        return $this->belongsToMany(Student::class, 'class_students', 'class_id', 'student_id')
            ->withPivot(['id', 'status', 'mode', 'enrolled_at'])
            ->withTimestamps();
    }

    /** Members now: an active place in the class and an active student account. */
    public function activeStudents(): BelongsToMany
    {
        return $this->students()->wherePivot('status', 'active')->where('students.status', 'active');
    }
}
