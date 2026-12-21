<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class AssignmentSubmission extends TenantModel
{
    protected $table = 'assignment_submissions';

    protected $fillable = [
        'assignment_id',
        'student_id',
        'attempt_number',
        'content',
        'file_path',
        'file_name',
        'file_size',
        'mime_type',
        'submitted_at',
        'is_late',
        'score',
        'feedback',
        'graded_by_user_id',
        'graded_at',
        'is_grade_published',
        'status',
    ];

    protected $casts = [
        'attempt_number' => 'integer',
        'file_size' => 'integer',
        'submitted_at' => 'datetime',
        'is_late' => 'boolean',
        'score' => 'decimal:2',
        'graded_at' => 'datetime',
        'is_grade_published' => 'boolean',
    ];

    public function assignment(): BelongsTo
    {
        return $this->belongsTo(Assignment::class, 'assignment_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(AssignmentAnswer::class, 'submission_id');
    }

    public function gradedBy(): BelongsTo
    {
        return $this->belongsTo(TenantUser::class, 'graded_by_user_id');
    }

    public function hasFile(): bool
    {
        return ! empty($this->file_path);
    }

    /** The student sees the score and feedback only after the teacher published the grade. */
    public function isGradeReleased(): bool
    {
        return (bool) $this->is_grade_published && $this->score !== null;
    }

    /**
     * Submitted and not graded, or auto-graded with an essay answer still waiting for the teacher. The grading inbox
     * and the assignments overview share this rule.
     */
    public function scopePendingGrading(Builder $query): Builder
    {
        return $query->where('status', 'submitted')->where(fn (Builder $q) => $q
            ->whereNull('score')
            ->orWhereHas('answers', fn (Builder $a) => $a->whereNull('awarded_points')));
    }
}
