<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Assignment extends TenantModel
{
    protected $table = 'assignments';

    protected $fillable = [
        'course_id',
        'lesson_id',
        'title',
        'description',
        'points_possible',
        'due_at',
        'allow_late',
        'late_penalty_percent',
        'allow_resubmission',
        'max_file_size_mb',
        'allowed_file_types',
        'status',
        'auto_release_model_answers',
    ];

    protected $casts = [
        'points_possible' => 'decimal:2',
        'due_at' => 'datetime',
        'allow_late' => 'boolean',
        'late_penalty_percent' => 'integer',
        'allow_resubmission' => 'boolean',
        'max_file_size_mb' => 'integer',
        'auto_release_model_answers' => 'boolean',
    ];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class, 'course_id');
    }

    public function lesson(): BelongsTo
    {
        return $this->belongsTo(Lesson::class, 'lesson_id');
    }

    public function questions(): HasMany
    {
        return $this->hasMany(AssignmentQuestion::class, 'assignment_id')->orderBy('sort_order', 'asc');
    }

    public function submissions(): HasMany
    {
        return $this->hasMany(AssignmentSubmission::class, 'assignment_id');
    }

    /**
     * The assignments a learner (student / parent) may list. The per-course list and GET /me/assignments share
     * this rule: drafts and archived assignments stay with the staff.
     */
    public function scopeVisibleToStudents(Builder $query): Builder
    {
        return $query->where($query->qualifyColumn('status'), 'published');
    }

    public function isPastDue(): bool
    {
        return $this->due_at !== null && now()->greaterThan($this->due_at);
    }
}
