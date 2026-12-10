<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * SEG-10 (P5 / OD-30): recurring weekly schedule slot for a class & optional hall.
 */
class ClassSchedule extends TenantModel
{
    protected $table = 'class_schedules';

    protected $fillable = [
        'class_id',
        'classroom_id',
        'day_of_week',
        'start_time',
        'end_time',
        'effective_from',
        'effective_until',
        'title',
        'attendance_mode',
        'is_active',
    ];

    protected $casts = [
        'day_of_week' => 'integer',
        'effective_from' => 'date',
        'effective_until' => 'date',
        'is_active' => 'boolean',
    ];

    public function schoolClass(): BelongsTo
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function classroom(): BelongsTo
    {
        return $this->belongsTo(Classroom::class, 'classroom_id');
    }

    public function sessions(): HasMany
    {
        return $this->hasMany(ClassSession::class, 'schedule_id');
    }
}
