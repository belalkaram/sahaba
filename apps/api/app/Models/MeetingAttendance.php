<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A student took the join link of a live from the platform (owner decision 2026-12-01).
 */
class MeetingAttendance extends TenantModel
{
    protected $table = 'meeting_attendances';

    protected $fillable = [
        'meeting_id',
        'student_id',
        'first_joined_at',
        'last_joined_at',
        'join_count',
    ];

    protected $casts = [
        'first_joined_at' => 'datetime',
        'last_joined_at' => 'datetime',
        'join_count' => 'integer',
    ];

    public function meeting(): BelongsTo
    {
        return $this->belongsTo(Meeting::class, 'meeting_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }
}
