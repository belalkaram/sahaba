<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LessonQuestionAnswer extends TenantModel
{
    protected $table = 'lesson_question_answers';

    protected $fillable = ['question_id', 'student_id', 'chosen_option', 'is_correct', 'answered_at'];

    protected $casts = ['chosen_option' => 'integer', 'is_correct' => 'boolean', 'answered_at' => 'datetime'];

    public function question(): BelongsTo
    {
        return $this->belongsTo(LessonQuestion::class, 'question_id');
    }

    public function student(): BelongsTo
    {
        return $this->belongsTo(Student::class, 'student_id');
    }
}
