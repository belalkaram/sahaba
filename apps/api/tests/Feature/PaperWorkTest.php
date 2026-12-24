<?php

namespace Tests\Feature;

use App\Models\Grade;
use App\Models\OfflineAssessmentScore;
use App\Models\OfflineHomeworkCheck;
use App\Models\SchoolClass;
use App\Models\Staff;
use App\Models\Student;
use App\Models\TenantUser;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\MakesAcademy;
use Tests\Feature\Concerns\MakesOfflineClass;
use Tests\TestCase;

/** The academic assistant marks paper homework and enters paper test scores; the family hears about it once. */
class PaperWorkTest extends TestCase
{
    use MakesAcademy, MakesOfflineClass, RefreshDatabase;

    private Staff $assistant;

    private SchoolClass $class;

    private SchoolClass $foreign;

    private Student $student;

    private Student $outsider;

    private TenantUser $parent;

    protected function setUp(): void
    {
        parent::setUp();
        $this->makeAcademy('off-paper');
        $teacher = $this->staff('المدرس', 'teacher');
        $this->assistant = $this->staff('المساعد', 'assistant');
        $this->class = $this->schoolClass($teacher);
        $this->foreign = $this->schoolClass($teacher);
        $this->assign($this->assistant, $this->class);
        $this->student = $this->student('طالب');
        $this->outsider = $this->student('من شعبة ثانية');
        $this->enroll($this->class, $this->student);
        $this->parent = $this->parentOf($this->student);
    }

    public function test_homework_is_marked_in_bulk_and_missing_homework_is_told_once(): void
    {
        $session = $this->classSession($this->class);
        $url = "/api/v1/sessions/{$session->id}/homework-checks/bulk";
        $mark = fn (string $status) => ['checks' => [['student_id' => $this->student->id, 'status' => $status, 'note' => 'ملاحظة'], ['student_id' => $this->outsider->id, 'status' => 'done']]];

        $this->as($this->assistant)->postJson($url, $mark('not_done'))->assertOk()->assertJsonPath('data.count', 1)->assertJsonPath('data.skipped', [$this->outsider->id]);
        $this->postJson($url, $mark('not_done'))->assertOk();
        $this->postJson("/api/v1/sessions/{$session->id}/homework-checks", ['student_id' => $this->student->id, 'status' => 'not_done'])->assertOk();
        $this->assertSame(1, OfflineHomeworkCheck::count());
        $this->assertSame(['homework_missing'], $this->noticesOf($this->parent));
        $this->assertSame(['homework_missing'], $this->noticesOf($this->student->user));

        $foreign = $this->classSession($this->foreign);
        $this->postJson("/api/v1/sessions/{$foreign->id}/homework-checks/bulk", $mark('done'))->assertForbidden();
        $this->postJson("/api/v1/sessions/{$session->id}/homework-checks", ['student_id' => $this->outsider->id, 'status' => 'done'])->assertStatus(422)->assertJsonPath('error.code', 'STUDENT_NOT_IN_CLASS');
        $session->update(['status' => 'cancelled']);
        $this->postJson($url, $mark('done'))->assertStatus(422)->assertJsonPath('error.code', 'SESSION_CLOSED');
    }

    public function test_the_assistant_creates_a_paper_test_and_scores_reach_the_family(): void
    {
        $this->as($this->assistant);
        $this->postJson("/api/v1/classes/{$this->foreign->id}/offline-assessments", ['title' => 'اختبار', 'max_score' => 20])->assertForbidden();
        $this->postJson("/api/v1/classes/{$this->class->id}/offline-assessments", ['title' => 'اختبار', 'max_score' => 20, 'session_id' => $this->classSession($this->foreign)->id])->assertStatus(422)->assertJsonPath('error.code', 'SESSION_NOT_IN_CLASS');
        $id = $this->postJson("/api/v1/classes/{$this->class->id}/offline-assessments", ['title' => 'اختبار الوحدة', 'max_score' => 20])->assertCreated()->json('data.assessment.id');
        $save = fn (array $cell) => $this->postJson("/api/v1/offline-assessments/{$id}/scores", ['scores' => [['student_id' => $this->student->id] + $cell]]);

        $save(['score' => 20.5])->assertStatus(422)->assertJsonPath('error.code', 'SCORE_ABOVE_MAX');
        $save(['score' => null])->assertOk()->assertJsonPath('data.count', 0);
        $this->assertSame(0, OfflineAssessmentScore::count() + Grade::count());

        $save(['score' => 15])->assertOk();
        $save(['score' => 15])->assertOk();
        $this->assertSame(['grade_published'], $this->noticesOf($this->parent));
        $save(['score' => 18])->assertOk();
        $this->assertEqualsCanonicalizing(['grade_published', 'grade_updated'], $this->noticesOf($this->parent));
        $this->assertEquals(90, Grade::sole()->percentage);

        foreach ([$this->student->user, $this->parent] as $reader) {
            $this->as($reader)->getJson("/api/v1/students/{$this->student->id}/grades")->assertOk()->assertJsonPath('data.grades.0.gradable_type', 'OfflineAssessment');
        }

        // Marked absent: the old number leaves the transcript.
        $this->as($this->assistant);
        $save(['is_absent' => true])->assertOk();
        $this->assertSame(0, Grade::count());
        $this->as($this->student)->postJson("/api/v1/offline-assessments/{$id}/scores", ['scores' => [['student_id' => $this->student->id, 'score' => 20]]])->assertForbidden();
    }
}
