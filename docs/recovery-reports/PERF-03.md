# Phase Report — PERF-03 Lesson access: no query per lesson

**Date:** 2026-12-10
**Status:** DONE
**Session scope:** PERF-03 (`docs/audit/2026-12-10-performance/README.md`)

## 1. Tasks

| Task | Finding IDs | Status | Evidence |
|---|---|---|---|
| PERF-03 | PERF-03 | DONE | `apps/api/tests/Feature/LessonAccessQueryCountTest.php` (5 tests) |

## 2. What changed

- `apps/api/app/Domain/Billing/Services/ContentAccessPolicy.php` — `canAccessLesson(?TenantUser $user, Lesson $lesson, ?Course $course = null)`: a caller that already holds the lesson's course passes it. It is used only when `$course->getKey() === $lesson->course_id`; otherwise (or when omitted) the course is loaded as before. The access rule itself is untouched and stays in one place.
- `apps/api/app/Http/Controllers/Api/Education/CourseController.php` (`outline`) and `LessonController.php` (`index`) — pass the course they already loaded.
- `apps/api/tests/Feature/LessonAccessQueryCountTest.php` — new.
- No migrations. No endpoint contract change (same JSON; `course` is not added to the serialized lessons — asserted), so `openapi.yaml` is unchanged.

Rejected alternative: `$lesson->setRelation('course', $course)` — the lessons are serialized with `toArray()`, so the course (with its modules and lessons) would leak into every lesson of the response.

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_test_perf03 php artisan test tests/Feature/LessonAccessQueryCountTest.php
          before the fix (source files at `belal`): 3 failed (query counts grow), 2 passed
          after the fix:                            5 passed, 28 assertions
apps/api> vendor/bin/pint --test                         → passed
apps/api> DB_DATABASE=lms_test_perf03 php artisan test   → see PR description (full-suite result)
```

## 4. Behavior verified

Measured by counting `QueryExecuted` events on the `tenant` connection during one HTTP request (after one discarded warm-up request per user, which absorbs one-time per-process queries). Courses: half the lessons in a module, half module-less, lesson 1 a free preview, one material per lesson.

| Endpoint (user) | 2 lessons before | 20 lessons before | after (2 and 20) |
|---|---|---|---|
| `GET /courses/{id}/outline` (student) | 19 | 37 | 18 |
| `GET /courses/{courseId}/lessons` (student) | 13 | 31 | 12 |
| `GET /courses/{courseId}/lessons` (teacher) | 8 | 26 | 7 |

Before: one `select * from courses where id = ?` per non-preview lesson (from `ContentAccessPolicy.php:153`). After: none. Materials, media assets and progress were already eager-loaded / loaded in one query; the per-course access decision was already memoised — no other per-lesson query remained.

Access unchanged: entitled student — every lesson allowed; not-enrolled student — free preview allowed, all others `not_enrolled` (outline and lesson list); teacher — own course lessons allowed; a course passed that is not the lesson's own does not unlock it (`test_a_course_that_is_not_the_lessons_own_is_ignored`). Existing `ContentManagementAndProgressTest` / `ContentAccessPolicyTest` run in the full suite.

## 5. Not done / limitations

- Query counts are measured in tests, not on production data or with timing.
- Other `canAccessLesson()` callers (lesson show/complete, material download, media embed, video events) handle one lesson per request and were left as they are.

## 6. Discovered (new issues, not fixed)

- Test environment: a junctioned `apps/api/vendor` makes Composer resolve `App\` (and the classmap) to the main checkout, because `vendor/composer/autoload_*.php` uses `dirname(__DIR__)`, which follows the junction. Tests in a worktree then run the **main checkout's** code. This worktree uses a real copy of `vendor` instead. Other agents using the junction setup may be testing unchanged code.
- `LessonController::index` checks the student's enrollment without `status = active` for the offline restriction, and returns draft lessons to students (the outline filters module-less drafts for students). Not changed here.

## 7. Decisions needed

- None.

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-03 status/evidence only)
- [ ] 04-capability-coverage-matrix.md — not touched (out of the allowed edits for PERF PRs; no capability changed)
- [x] changelog.md (PERF-03 line only)
- [ ] openapi.yaml — no contract change
- [ ] ADR — none (no architecture change)
