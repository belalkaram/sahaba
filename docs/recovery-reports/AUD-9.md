# Phase Report — AUD-9 Teacher assigns their own assistants

**Date:** 2026-12-02
**Status:** DONE (code + tests + docs + browser check; not committed)
**Session scope:** AUD-9 (owner decision 2026-12-01: an assistant sees the classes and materials assigned to them through the teacher, edits attendance, and all of it shows to the teacher)

## 1. Tasks

| Task | Finding IDs | Status | Evidence |
|---|---|---|---|
| AUD-9 | owner decision | DONE | `tests/Feature/TeacherAssistantAssignmentTest.php` 9/9; full API suite 438/438 on Postgres; browser check on `/teacher/classes/[id]` and `/teacher/courses/[id]` (settings tab) |

## 2. What changed

- Backend
  - `app/Domain/Identity/Services/AssistantAssignmentService.php` (new) — list assigned + candidate assistants; assign (assistant-type, active only; one row per assistant and resource under a row lock); unassign; audit entries.
  - `app/Http/Controllers/Api/Identity/AssistantAssignmentController.php` (new) — thin controller; proves the class/course is in the caller's `classes.update` / `courses.update` scope via `ScopeResolver::authorize()`.
  - `routes/api.php` — 6 routes (below), inside the `offline` (classes) and `online` (courses) module groups.
- Frontend
  - `src/features/assistants/assistants-api.ts`, `assistants-panel.tsx` (new) — "المساعدين" panel: list, add from a picker, remove with confirmation; loading / error (with retry) / empty states; hidden on 403.
  - `src/app/teacher/classes/[id]/page.tsx` (+4 lines), `src/app/teacher/courses/[id]/page.tsx` (+7/-1, panel at the top of the settings tab).
- Migrations: none.
- Endpoints (all `tenant.auth`):
  - `GET /classes/{id}/assistants`, `POST /classes/{id}/assistants`, `DELETE /classes/{id}/assistants/{staffId}` — `classes.update` — scope own/branch/tenant via `ScopeResolver` — module `offline`.
  - `GET /courses/{id}/assistants`, `POST /courses/{id}/assistants`, `DELETE /courses/{id}/assistants/{staffId}` — `courses.update` — scope via `ScopeResolver` — module `online`.
  - Audit actions: `class.assistant_assigned`, `class.assistant_unassigned`, `course.assistant_assigned`, `course.assistant_unassigned`.

## 3. Commands run (exact) and results

```text
apps/api> DB_DATABASE=lms_aud9_test php artisan test --filter=TeacherAssistantAssignmentTest  → 9 tests, 48 assertions, 0 failures
apps/api> DB_DATABASE=lms_aud9_test php artisan test                                       → 438 tests, 3410 assertions, 0 failures
apps/api> vendor/bin/pint --test <touched files>                                           → passed
apps/web> npx tsc --noEmit                                                                 → 0 errors
apps/web> npx eslint src/features/assistants + the two pages                               → 0 errors, 0 new warnings (5 old warnings in the pages)
apps/web> npm run lint:design                                                              → design-system check passed
apps/web> npm test                                                                         → 38/38
apps/web> npm run build                                                                    → not run
apps/web> npx playwright test                                                              → not run
```

Browser check (worktree API on :8019 + web on :3019, isolated DB `lms_aud9_dev`, seeded demo teacher): class page shows the seeded assistant; remove (confirm dialog) → empty state + picker; add back → listed again. Course settings tab: add → listed; remove → empty state. No console errors.

## 4. Behavior verified

- Before: only an admin with `staff.manage` could assign staff (`POST /staff/{id}/assignments`); a teacher had no way to give an assistant access to their class/course.
- After:
  - Teacher assigns an assistant to their own class → 201, row + audit entry; again → 200, no duplicate (`test_teacher_assigns_an_assistant_to_their_own_class_and_it_is_audited`).
  - Another teacher's class → 403 for list and add (`test_teacher_cannot_assign_to_another_teachers_class`); remove → 403 (`test_teacher_cannot_remove_an_assistant_from_another_teachers_class`).
  - Non-assistant staff or unknown id → 422 (`test_teacher_cannot_assign_a_staff_member_who_is_not_an_assistant`).
  - Assistant cannot assign themselves → 403 (`test_an_assistant_cannot_assign_themselves`).
  - Assigned assistant records and corrects attendance and the teacher's report shows it; unassigned assistant → 403 on both (`test_assigned_assistant_records_and_corrects_attendance_and_unassigned_one_cannot`).
  - Listing returns assigned + candidates (assistants only); removal is audited and revokes attendance access (`test_teacher_lists_and_removes_assistants_and_removal_revokes_access`).
  - Course: assignment grants `GET /courses/{id}` to the assistant, removal takes it away; other teacher's course 403; non-assistant 422 (`test_teacher_assigns_an_assistant_to_their_own_course_only`).
  - A token from another academy → 401 (`test_teacher_token_is_rejected_by_another_tenant`).

## 5. Not done / limitations

- No "assistant belongs to teacher X" link exists in the data: a teacher picks from all active assistants of the academy. Creating assistant accounts stays with the admin (`staff.manage`).
- `npm run build` and Playwright were not run (no new route; the pages compiled and worked in the dev server).

## 6. Discovered (new issues, not fixed)

- `staff_assignments` has no unique index on (`staff_id`, `assignable_type`, `assignable_id`); the admin route `POST /staff/{id}/assignments` (`UserManagementService::assignStaff`) still inserts duplicates. Adding the index needs a duplicate check on production data first (same pattern as AUD-11).

## 7. Decisions needed

- Should assistants be tied to a specific teacher (so a teacher only sees "their" assistants in the picker)? Today any active assistant of the academy is offered.
