# Phase Report — PERF-10 Student /me/assignments and /me/exams (enrolled courses only)

**Date:** 2026-12-10
**Status:** VERIFIED (PR open, not merged)
**Session scope:** PERF-10 (`docs/audit/2026-12-10-performance/README.md`)

## 1. Tasks

| Task | Finding | Status | Evidence |
|---|---|---|---|
| PERF-10 | Student pages fetch per course; course list not limited to enrolment | VERIFIED | `tests/Feature/MyAssessmentsTest.php` (9 tests), full API suite, web tsc/lint/build/unit |

## 2. What changed

Backend
- `app/Domain/Assessment/Services/StudentAssessmentFeed.php` (new) — builds both lists: active-enrollment sub-query, learner visibility scope, own submissions/attempts eager loaded with `student_id = caller`, release rules, filters, bounded paging, explicit output (no raw model serialization).
- `app/Http/Controllers/Api/Me/MyAssessmentController.php` (new) — thin: student check (403 `NOT_A_STUDENT`), query validation, `ApiResponse::paginated`.
- `app/Models/Assignment.php` — `scopeVisibleToStudents` (status `published`).
- `app/Models/Exam.php` — `scopeVisibleToStudents`, `isVisibleToStudents` (also used by `isOpen`), `isScoreReleasedToStudents` (`show_results = after_submit` or grades published).
- `app/Models/AssignmentSubmission.php` — `isGradeReleased` (grade published and scored).
- `AssignmentController::index` — learners (assignments.view scope `self`/`linked`, or no scope: fail closed) get `visibleToStudents`; staff unchanged.
- `ExamController::index` — uses the shared scope (same rule as before); `results()` uses `isScoreReleasedToStudents` in the `never` branch (equivalent).
- `routes/api.php` — two routes in the `me` group.

Endpoints
- `GET /me/assignments` — `tenant.auth`, `tenant.module:assessment`, `tenant.can:assignments.view`; student profile required.
- `GET /me/exams` — same with `tenant.can:exams.view`.
- Query: `course_id` (uuid), `upcoming` (bool), `page`, `per_page` (1..100, default 50). Response: `{ data: [...], meta.pagination }`.

Frontend
- `features/student-assessments/{types.ts, api/, hooks/, components/}` (new): API client, `useMyAssignments` / `useMyExams` keyed on the student id, `MyAssessmentsFailure` (403 / error), `TruncatedNotice`.
- `app/student/assignments`, `app/student/exams`, `app/student/assessments` — one request each (assessments: two), honest loading / empty / 403 / error states. Status badge on assignments now reflects the student's own state (مستحق / سلّمته / انصحّح).
- `app/student/dashboard` — one parallel batch, effect keyed on `user?.student?.id`; sessions via existing `GET /me/sessions` (`attendanceApi.getMySessions`).
- `features/student-dashboard/.../student-activity-widget.tsx` — takes `MyAssignment[]`; shows a score only when it is not null (released).
- `features/assessment/assignment-solver.tsx` — prop narrowed to `Pick<Assignment, 'id' | 'allow_resubmission'>` (the fields it uses).

Migrations: none.

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_test_perf10 php vendor/bin/phpunit --filter=MyAssessmentsTest  → 9 passed, 66 assertions
apps/api> DB_DATABASE=lms_test_perf10 php vendor/bin/phpunit                            → see PR body (full suite)
apps/api> vendor/bin/pint --test <changed files>                                        → passed
apps/web> npx tsc --noEmit                                                               → no errors
apps/web> npm run lint                                                                   → 0 errors, 189 warnings (none new in edited files)
apps/web> npx next build --webpack                                                       → success
apps/web> npm test                                                                       → 41 pass, 0 fail
```

`php artisan test` and plain `npm run build` (Turbopack) cannot run in the git worktree used for this task: the dependency folders are junctions to the main checkout, so `artisan test` loads the main checkout's Composer autoloader (fatal "Cannot redeclare class") and Turbopack refuses `node_modules` outside its root. `vendor/bin/phpunit` (what `artisan test` wraps) and `next build --webpack` were used instead.

## 4. Behavior verified

- Before: dashboard 3 sequential phases (5 calls, then 1 per course, then 1 per class, then the snapshot); assignments/exams pages 1 + N calls; assessments 1 + 2N calls, N = every published course plus enrolled ones. After: dashboard 7 calls in one parallel batch; assignments 1, exams 1, assessments 2.
- Only active enrollments; not published-but-not-enrolled, not dropped — `test_student_sees_only_published_items_of_active_enrollments`.
- Drafts / archived / closed excluded exactly as the per-course lists — same test + `test_per_course_lists_apply_the_same_learner_visibility`.
- Scores/feedback hidden until released — `test_assignment_score_and_feedback_hidden_until_grade_is_published`, `test_exam_score_hidden_until_released`.
- Another student's submission/attempt never leaks — `test_another_students_submission_and_attempt_never_leak`.
- Teacher, owner, parent → 403; no token → 401 — `test_non_students_are_forbidden`.
- Other tenant (same student/user ids, enrolled, published) never returned; tenant-A token is 401 in tenant B — `test_other_tenant_items_are_never_returned`.
- Read query count identical for 2 and 8 courses — `test_query_count_does_not_grow_with_the_number_of_courses`.
- Filters and bounds (`upcoming`, `course_id`, `per_page` ≤ 100, invalid uuid 422) — `test_filters_and_bounded_paging`.

## 5. Not done / limitations

- Pages load one bounded page (100 items) per list; when a student has more, a notice says how many are shown. No "load more" yet.
- Status filtering (open / submitted / graded tabs) stays client-side; the server offers `course_id` and `upcoming` only.
- The dashboard still calls the course catalog (`GET /courses`) for its course widgets; catalog semantics were not changed (task item 3).
- `GET /me/sessions` returns every session of the student's classes (no bound) — as the per-class calls did before.
- No Playwright test added for these pages.

## 6. Discovered (new issues, not fixed)

- `GET /courses/{id}/assignments/{id}` (show) returns the student's submission with `score` / `feedback` even before the grade is published; `GET /courses/{id}/exams/{id}` returns `student_attempts` with scores regardless of `show_results`.
- `docs/backend/openapi.yaml` already has a duplicated `/courses` key (strict YAML parsers reject the file).
- Before this change the per-course list carried no `my_submission`, so the assessments page always showed every item as open and its "submitted"/"graded" tabs were always empty. They now show real data.
- In git worktrees with junctioned `vendor`, `php artisan test` runs the main checkout's code; agents/CI using that setup should copy `vendor/composer` + `vendor/autoload.php` locally (done here) and run `vendor/bin/phpunit`.

## 7. Decisions needed

- Should per-course `GET /courses/{id}/assignments` keep hiding archived assignments from students (now consistent with exams), or should students keep seeing archived work they submitted?
- Should exam scores for `show_results = never` stay visible once grades are published (current results-endpoint behavior, kept here)?

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-10 status/evidence)
- [ ] 04-capability-coverage-matrix.md — not touched (parallel PERF PRs; instructions limit edits)
- [x] changelog.md
- [x] openapi.yaml (`/me/assignments`, `/me/exams`)
- [ ] ADR — none (no architecture change)
