<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** ORG-5: a question the teacher puts at a moment of a lesson's video. */
class LessonQuestion extends TenantModel
{
    protected $table = 'lesson_questions';

    protected $fillable = ['lesson_id', 'at_seconds', 'prompt', 'options', 'correct_option', 'explanation', 'is_required'];

    protected $casts = [
        'at_seconds' => 'integer',
        'options' => 'array',
        'correct_option' => 'integer',
        'is_required' => 'boolean',
    ];

    public function lesson(): BelongsTo
    {
        return $this->belongsTo(Lesson::class, 'lesson_id');
    }

    public function answers(): HasMany
    {
        return $this->hasMany(LessonQuestionAnswer::class, 'question_id');
    }
}
