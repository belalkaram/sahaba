<?php

namespace App\Domain\Education\Services;

use App\Models\Lesson;
use App\Models\LessonQuestion;
use App\Models\LessonQuestionAnswer;
use App\Models\Student;
use Illuminate\Support\Collection;
use Illuminate\Validation\ValidationException;

/** ORG-5: questions inside a lesson. A student answers once; the right answer is told only after that. */
class LessonQuestionService
{
    public const MAX_PER_LESSON = 50;

    /** @return Collection<int, array<string, mixed>> without the right answer until the student has answered */
    public function forStudent(Lesson $lesson, Student $student): Collection
    {
        $questions = $this->questions($lesson);
        $answers = $questions->isEmpty() ? collect() : LessonQuestionAnswer::where('student_id', $student->id)
            ->whereIn('question_id', $questions->pluck('id'))->get()->keyBy('question_id');

        return $questions->map(fn (LessonQuestion $q) => $this->presentToStudent($q, $answers->get($q->id)))->values();
    }

    /** @return Collection<int, array<string, mixed>> with how many answered, and how many were right */
    public function forStaff(Lesson $lesson): Collection
    {
        return LessonQuestion::where('lesson_id', $lesson->id)
            ->withCount(['answers', 'answers as correct_answers_count' => fn ($q) => $q->where('is_correct', true)])
            ->orderBy('at_seconds')->orderBy('created_at')->get()
            ->map(fn (LessonQuestion $q) => $q->toArray());
    }

    /** @return array<string, mixed> */
    public function answer(LessonQuestion $question, Student $student, int $option): array
    {
        if (! array_key_exists($option, $question->options)) {
            throw ValidationException::withMessages(['option' => ['اختر إجابة من الإجابات الموجودة.']]);
        }

        // The first answer stays: a second one, or the same request sent twice, returns it unchanged.
        $answer = LessonQuestionAnswer::createOrFirst(
            ['question_id' => $question->id, 'student_id' => $student->id],
            ['chosen_option' => $option, 'is_correct' => $option === $question->correct_option, 'answered_at' => now()],
        );

        return $this->presentToStudent($question, $answer);
    }

    /** @param array<string, mixed> $data */
    public function update(LessonQuestion $question, array $data): LessonQuestion
    {
        if (isset($data['options']) && $data['options'] !== $question->options && $question->answers()->exists()) {
            throw ValidationException::withMessages(['options' => ['جاوب طلاب على هذا السؤال، فما تتغير إجاباته. احذفه وأضف سؤال جديد.']]);
        }
        $this->assertCorrectOption($data['correct_option'] ?? $question->correct_option, $data['options'] ?? $question->options);

        $question->getConnection()->transaction(function () use ($question, $data) {
            $question->update($data);
            if ($question->wasChanged('correct_option')) {
                $question->answers()->where('chosen_option', $question->correct_option)->update(['is_correct' => true]);
                $question->answers()->where('chosen_option', '!=', $question->correct_option)->update(['is_correct' => false]);
            }
        });

        return $question;
    }

    /** @param list<string> $options */
    public function assertCorrectOption(int $correct, array $options): void
    {
        if (! array_key_exists($correct, $options)) {
            throw ValidationException::withMessages(['correct_option' => ['حدد الإجابة الصحيحة من الإجابات.']]);
        }
    }

    /** Required questions the student has not answered: the lesson is not finished before them. */
    public function hasUnansweredRequired(Lesson $lesson, Student $student): bool
    {
        return LessonQuestion::where('lesson_id', $lesson->id)->where('is_required', true)
            ->whereDoesntHave('answers', fn ($q) => $q->where('student_id', $student->id))
            ->exists();
    }

    /** @return Collection<int, array<string, mixed>> one line per student who answered something */
    public function results(Lesson $lesson): Collection
    {
        $questionIds = LessonQuestion::where('lesson_id', $lesson->id)->pluck('id');

        return LessonQuestionAnswer::with('student.user')->whereIn('question_id', $questionIds)->get()
            ->groupBy('student_id')
            ->map(fn (Collection $answers) => [
                'student_id' => $answers->first()->student_id,
                'name' => $answers->first()->student?->user?->name,
                'student_code' => $answers->first()->student?->student_code,
                'answered' => $answers->count(),
                'correct' => $answers->where('is_correct', true)->count(),
                'total' => $questionIds->count(),
                'last_answer_at' => $answers->max('answered_at')?->toIso8601String(),
            ])->sortBy('name')->values();
    }

    /** @return Collection<int, LessonQuestion> */
    private function questions(Lesson $lesson): Collection
    {
        return LessonQuestion::where('lesson_id', $lesson->id)->orderBy('at_seconds')->orderBy('created_at')->get();
    }

    /** @return array<string, mixed> */
    private function presentToStudent(LessonQuestion $question, ?LessonQuestionAnswer $answer): array
    {
        return [
            'id' => $question->id,
            'at_seconds' => $question->at_seconds,
            'prompt' => $question->prompt,
            'options' => $question->options,
            'is_required' => $question->is_required,
            'answer' => $answer === null ? null : [
                'chosen_option' => $answer->chosen_option,
                'is_correct' => $answer->is_correct,
                'correct_option' => $question->correct_option,
                'explanation' => $question->explanation,
            ],
        ];
    }
}
