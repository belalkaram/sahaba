<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Entitlement;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\LessonQuestion;
use App\Models\LessonQuestionAnswer;
use App\Models\MediaAsset;
use App\Models\Staff;
use App\Models\Student;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\TestCase;

/** ORG-1 / ORG-5: who gets a video's address, lesson dates, units in order, questions inside a lesson. */
class LessonContentRulesTest extends TestCase
{
    use MakesAcademy, RefreshDatabase;

    private Staff $teacher;

    private Student $member;

    private Student $outsider;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('org-'.Str::lower(Str::random(6)));
        $this->teacher = $this->staff('Teacher', 'teacher');
        $this->member = $this->student('Member');
        $this->outsider = $this->student('Outsider');
        $this->course = Course::create(['teacher_staff_id' => $this->teacher->id, 'title' => 'فيزياء', 'status' => 'published', 'is_free' => false]);
        Enrollment::create(['student_id' => $this->member->id, 'course_id' => $this->course->id, 'status' => 'active', 'mode' => 'both', 'enrolled_at' => now()]);
        Entitlement::create(['student_id' => $this->member->id, 'entitlement_key' => 'course:'.$this->course->id, 'is_active' => true, 'reason' => 'test']);
    }

    private function lesson(array $with = [], ?string $moduleId = null): Lesson
    {
        $lesson = Lesson::create($with + ['course_id' => $this->course->id, 'module_id' => $moduleId, 'title' => 'درس', 'content' => 'SECRET-TEXT', 'type' => 'video', 'status' => 'published', 'sort_order' => 1, 'duration_seconds' => 600]);
        MediaAsset::create(['title' => 'V', 'provider' => 'youtube', 'external_media_id' => 'SECRET-ID', 'media_type' => 'video', 'embed_url' => 'https://v.test/SECRET-URL', 'playback_url' => 'https://v.test/SECRET-URL', 'status' => 'ready', 'course_id' => $this->course->id, 'lesson_id' => $lesson->id, 'metadata' => ['raw' => 'SECRET-RAW']]);
        $lesson->materials()->create(['title' => 'N', 'kind' => 'link', 'url' => 'https://v.test/SECRET-FILE', 'sort_order' => 1]);

        return $lesson;
    }

    public function test_no_list_gives_a_student_the_address_of_a_video(): void
    {
        $lesson = $this->lesson();
        $paths = ['/courses', "/courses/{$this->course->id}", "/courses/{$this->course->id}/outline", "/courses/{$this->course->id}/lessons", "/courses/{$this->course->id}/lessons/{$lesson->id}", "/courses/{$this->course->id}/modules", '/media', '/me/progress'];
        foreach ($paths as $path) {
            foreach ([$this->outsider, $this->member] as $student) {
                $body = $this->as($student)->getJson('/api/v1'.$path)->getContent();
                foreach (['SECRET-URL', 'SECRET-ID', 'SECRET-RAW'] as $secret) {
                    $this->assertStringNotContainsString($secret, $body, $path);
                }
                if ($student === $this->outsider) {
                    $this->assertStringNotContainsString('SECRET-TEXT', $body, $path);
                    $this->assertStringNotContainsString('SECRET-FILE', $body, $path);
                }
            }
        }

        $media = MediaAsset::firstOrFail();
        $this->as($this->outsider)->getJson("/api/v1/media/{$media->id}/embed")->assertForbidden();
        $this->as($this->member)->getJson("/api/v1/media/{$media->id}/embed")->assertOk()->assertJsonStructure(['data' => ['embed_url']]);
        $this->as($this->member)->getJson("/api/v1/media/{$media->id}")->assertForbidden();
        $this->as($this->member)->getJson("/api/v1/courses/{$this->course->id}/lessons/{$lesson->id}")->assertOk()
            ->assertJsonPath('data.lesson.content', 'SECRET-TEXT')->assertJsonPath('data.lesson.media_assets.0.id', $media->id);
    }

    public function test_the_library_of_a_teacher_has_only_their_subjects(): void
    {
        $lesson = $this->lesson();
        $other = $this->staff('Other', 'teacher');
        $this->as($this->teacher)->getJson('/api/v1/media')->assertOk()->assertJsonCount(1, 'data.media_assets')->assertJsonPath('data.media_assets.0.external_media_id', 'SECRET-ID');
        $this->as($other)->getJson('/api/v1/media')->assertOk()->assertJsonCount(0, 'data.media_assets');
        $this->as($other)->getJson('/api/v1/media/'.MediaAsset::firstOrFail()->id)->assertNotFound();
        $this->as($other)->postJson('/api/v1/media', ['title' => 'X', 'provider' => 'youtube', 'external_id' => 'dQw4w9WgXcQ', 'lesson_id' => $lesson->id])->assertForbidden();
        $this->as($this->teacher)->postJson('/api/v1/media', ['title' => 'X', 'provider' => 'youtube', 'external_id' => 'dQw4w9WgXcQ', 'lesson_id' => $lesson->id])->assertCreated();
    }

    public function test_lesson_dates_and_drafts_are_kept_by_the_server(): void
    {
        $media = fn (Lesson $l) => $this->as($this->member)->getJson('/api/v1/media/'.$l->mediaAssets()->value('id').'/embed');
        $open = $this->lesson(['available_from' => now()->subDay(), 'available_until' => now()->addDay()]);
        $media($open)->assertOk();

        foreach ([['closed', ['available_until' => now()->subMinute()]], ['not_open_yet', ['available_from' => now()->addHour()]], ['draft', ['status' => 'draft']], ['closed', ['available_until' => now()->subMinute(), 'is_free_preview' => true]]] as [$reason, $with]) {
            $lesson = $this->lesson($with);
            $media($lesson)->assertForbidden()->assertJsonPath('error.code', 'LESSON_LOCKED')->assertJsonPath('error.details.reason', $reason);
            $this->as($this->member)->postJson("/api/v1/lessons/{$lesson->id}/complete")->assertForbidden();
            $this->as($this->member)->postJson("/api/v1/lessons/{$lesson->id}/events", ['events' => [['type' => 'end', 'position_seconds' => 600]]])->assertForbidden();
            $this->as($this->teacher)->getJson('/api/v1/media/'.$lesson->mediaAssets()->value('id').'/embed')->assertOk();
        }
        $this->assertSame(0, LessonProgress::count());

        $put = fn (array $data) => $this->as($this->teacher)->putJson("/api/v1/lessons/{$open->id}", $data);
        $put(['available_until' => now()->subDays(3)->toIso8601String()])->assertUnprocessable();
        $put(['available_until' => '2030-01-01T10:00:00+03:00'])->assertOk();
        $this->assertSame('2030-01-01T07:00:00+00:00', $open->fresh()->available_until->toIso8601String());
        $put(['available_until' => null, 'available_from' => null])->assertOk();
        $this->assertNull($open->fresh()->available_until);
    }

    public function test_units_open_in_order_only_when_the_teacher_wants(): void
    {
        [$one, $two, $three] = array_map(fn ($i) => $this->course->modules()->create(['title' => "وحدة {$i}", 'sort_order' => $i, 'status' => 'published']), [1, 2, 3]);
        $first = $this->lesson([], $one->id);
        $this->lesson(['available_until' => now()->subDay()], $one->id); // over: holds nobody back
        $second = $this->lesson([], $two->id);
        $third = $this->lesson([], $three->id);
        $get = fn (Lesson $l) => $this->as($this->member)->getJson("/api/v1/courses/{$this->course->id}/lessons/{$l->id}");

        $get($third)->assertOk();
        $this->as($this->teacher)->putJson("/api/v1/courses/{$this->course->id}", ['units_in_order' => true])->assertOk();
        $get($first)->assertOk();
        $get($second)->assertForbidden()->assertJsonPath('error.details.reason', 'previous_unit');
        $this->as($this->member)->postJson("/api/v1/lessons/{$first->id}/complete")->assertOk();
        $get($second)->assertOk();
        $get($third)->assertForbidden();

        $queries = 0;
        DB::listen(function ($q) use (&$queries) {
            $queries += (int) str_contains($q->sql, 'lesson_progress.');
        });
        $this->as($this->member)->getJson("/api/v1/courses/{$this->course->id}/outline")->assertOk()
            ->assertJsonPath('data.course.modules.1.lessons.0.access.allowed', true)
            ->assertJsonPath('data.course.modules.2.lessons.0.access.reason', 'previous_unit')
            ->assertJsonPath('data.course.modules.2.lessons.0.content', null);
        $this->assertLessThanOrEqual(1, $queries);
    }

    public function test_questions_inside_a_lesson(): void
    {
        $lesson = $this->lesson();
        $url = "/api/v1/lessons/{$lesson->id}/questions";
        $data = ['at_seconds' => 90, 'prompt' => 'كم ٢+٢؟', 'options' => ['٣', '٤', '٥'], 'correct_option' => 1, 'explanation' => 'لأنها أربعة', 'is_required' => true];

        $other = $this->staff('Other', 'teacher');
        $this->as($other)->postJson($url, $data)->assertForbidden();
        $this->as($this->member)->postJson($url, $data)->assertForbidden();
        $this->as($this->teacher)->postJson($url, ['correct_option' => 7] + $data)->assertUnprocessable();
        $id = $this->as($this->teacher)->postJson($url, $data)->assertCreated()->json('data.question.id');
        $this->as($this->teacher)->postJson($url, ['at_seconds' => 30, 'is_required' => false] + $data)->assertCreated();

        // In the order of the video; the right answer is not told before the student answers.
        $seen = $this->as($this->member)->getJson($url)->assertOk()->assertJsonCount(2, 'data.questions')->assertJsonPath('data.questions.0.at_seconds', 30);
        $this->assertStringNotContainsString('correct_option', $seen->getContent());
        $this->assertStringNotContainsString('لأنها', json_encode($seen->json(), JSON_UNESCAPED_UNICODE));
        $this->as($this->outsider)->getJson($url)->assertForbidden();
        $this->as($this->outsider)->postJson("/api/v1/lesson-questions/{$id}/answer", ['option' => 1])->assertForbidden();

        // The required one holds the lesson, by hand and by watching to the end.
        $this->as($this->member)->postJson("/api/v1/lessons/{$lesson->id}/complete")->assertUnprocessable()->assertJsonPath('error.code', 'QUESTIONS_UNANSWERED');
        $end = fn () => $this->as($this->member)->postJson("/api/v1/lessons/{$lesson->id}/events", ['events' => [['type' => 'end', 'position_seconds' => 300]]])->assertOk();
        $end()->assertJsonPath('data.progress.completed_at', null);

        $answer = fn (int $option) => $this->as($this->member)->postJson("/api/v1/lesson-questions/{$id}/answer", ['option' => $option]);
        $answer(9)->assertUnprocessable();
        $answer(0)->assertOk()->assertJsonPath('data.question.answer.is_correct', false)->assertJsonPath('data.question.answer.correct_option', 1);
        $answer(1)->assertOk()->assertJsonPath('data.question.answer.chosen_option', 0); // the first answer stays
        $this->assertSame(1, LessonQuestionAnswer::count());
        $this->assertNotNull($end()->json('data.progress.completed_at'));

        // What the teacher sees, and a corrected key.
        $this->as($this->teacher)->getJson($url)->assertJsonPath('data.questions.1.answers_count', 1)->assertJsonPath('data.questions.1.correct_answers_count', 0);
        $this->as($this->teacher)->putJson("/api/v1/lesson-questions/{$id}", ['options' => ['أ', 'ب']])->assertUnprocessable();
        $this->as($this->teacher)->putJson("/api/v1/lesson-questions/{$id}", ['correct_option' => 0])->assertOk();
        $this->as($this->teacher)->getJson("/api/v1/lessons/{$lesson->id}/question-results")->assertOk()->assertJsonPath('data.results.0.correct', 1)->assertJsonPath('data.results.0.total', 2);
        $this->as($other)->getJson("/api/v1/lessons/{$lesson->id}/question-results")->assertForbidden();
        $this->as($other)->deleteJson("/api/v1/lesson-questions/{$id}")->assertForbidden();
        $this->as($this->teacher)->deleteJson("/api/v1/lesson-questions/{$id}")->assertOk();
        $this->assertSame(1, LessonQuestion::count());
    }
}
