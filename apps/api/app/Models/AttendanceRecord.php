<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AttendanceRecord extends TenantModel
{
    protected $table = 'attendance_records';

    protected $fillable = [
        'session_id',
        'student_id',
        'recorded_by_user_id',
        'status',
        'attendance_mode',
        'notes',
        'recorded_at',
        'is_makeup',
        'makeup_for_session_id',
    ];

    protected $casts = [
        'recorded_at' => 'datetime',
        'is_makeup' => 'boolean',
    ];

    /** Both count as attended everywhere. */
    public const ATTENDED = ['present', 'late'];

    public function wasAttended(): bool
    {
        return in_array($this->status, self::ATTENDED, true);
    }

    /** Without the absences the student made up in another class: the make-up itself is counted instead. */
    public function scopeNotMadeUp(Builder $query): void
    {
        $query->where(fn ($q) => $q->where('attendance_records.status', '!=', 'absent')
            ->orWhereNotExists(fn ($m) => $m->selectRaw('1')->from('attendance_records as makeups')
                ->whereColumn('makeups.makeup_for_session_id', 'attendance_records.session_id')
                ->whereColumn('makeups.student_id', 'attendance_records.student_id')
                ->whereIn('makeups.status', self::ATTENDED)));
    }

    /** The session this make-up replaces. */
    public function makeupFor(): BelongsTo
    {
        return $this->belongsTo(ClassSession::class, 'makeup_for_session_id');
    }

    public function session(): BelongsTo
    {
        return $this->belongsTo(ClassSession::class, 'session_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(TenantUser::class, 'recorded_by_user_id');
    }

    public function changes(): HasMany
    {
        return $this->hasMany(AttendanceRecordChange::class, 'attendance_record_id')->orderBy('created_at', 'desc');
    }
}
