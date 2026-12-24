<?php

namespace App\Models;

use DomainException;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ClassSession extends TenantModel
{
    protected $table = 'sessions';

    protected $fillable = [
        'class_id',
        'classroom_id',
        'schedule_id',
        'title',
        'starts_at',
        'ends_at',
        'attendance_mode',
        'timing_mode',
        'grace_period_minutes',
        'status',
        'reopened_until',
        'schedule_slot_at',
    ];

    protected $casts = [
        'starts_at' => 'datetime',
        'ends_at' => 'datetime',
        'reopened_until' => 'datetime',
        'schedule_slot_at' => 'datetime',
    ];

    /** Deleting a session would cascade to its attendance: a session with history is cancelled or archived instead. */
    protected static function booted(): void
    {
        static::deleting(function (self $session) {
            if ($session->attendanceRecords()->exists() || $session->homeworkChecks()->exists() || $session->offlineAssessments()->exists()) {
                throw new DomainException('SESSION_HAS_HISTORY');
            }
        });
    }

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class, 'classroom_id');
    }

    public function schedule(): BelongsTo
    {
        return $this->belongsTo(ClassSchedule::class, 'schedule_id');
    }

    public function attendanceRecords(): HasMany
    {
        return $this->hasMany(AttendanceRecord::class, 'session_id');
    }

    public function homeworkChecks(): HasMany
    {
        return $this->hasMany(OfflineHomeworkCheck::class, 'session_id');
    }

    public function offlineAssessments(): HasMany
    {
        return $this->hasMany(OfflineAssessment::class, 'session_id');
    }
}
