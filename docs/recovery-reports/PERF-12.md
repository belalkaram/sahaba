# Phase Report — PERF-12 Exam builder split into components

**Date:** 2026-12-10
**Status:** IMPLEMENTED (code + automated checks pass); manual browser run against the API still pending
**Session scope:** PERF-12

## 1. Tasks

| Task | Finding IDs | Status | Evidence |
|---|---|---|---|
| PERF-12 | PERF-12 (`docs/audit/2026-12-10-performance/README.md`) | IMPLEMENTED | `apps/web/tests/exam-builder.test.ts` (16 tests), tsc/lint/build below |

## 2. What changed

Frontend only. No API, migration or endpoint change.

- `apps/web/src/app/teacher/courses/[id]/exams/[examId]/builder/page.tsx` — 1,160 → 113 lines. Composes the feature; holds only preview mode and which question the editor is open for.
- New `apps/web/src/features/assessment/exam-builder/`:

```text
exam-builder/
  hooks/
    use-exam-builder.ts       exam, questions, banks, settings draft, load / save settings / publish / close (stable callbacks)
    use-question-actions.ts   add / edit / delete / reorder questions (reads the list through a ref, so callbacks stay stable)
    use-bank-import.ts        bank import modal state + import
  components/
    exam-builder-header.tsx   breadcrumb, title, status badge, actions (memo)
    builder-feedback-banner.tsx
    exam-preview.tsx          student preview + memoized preview cards
    questions-panel.tsx       count, total, add/import buttons, empty state, list (memo)
    question-list-item.tsx    one row (memo)
    exam-settings-form.tsx    settings sidebar form (memo, controlled)
    publish-checklist.tsx     "ready to publish?" (memo)
    question-editor-modal.tsx add/edit modal; owns its draft, emits once on save
    question-answer-fields.tsx type-specific answer fields of the editor
    bank-import-modal.tsx
  lib/
    exam-questions.ts         totalPoints, canPublishExam, moveQuestion, toReorderItems, labels, status badge
    question-draft.ts         draft shape, draft<->question, payload mapping, option edits, submit validation
    exam-settings.ts          settings draft, draft<->exam, payload mapping, split-window warning
    api-message.ts            API error message or fallback
```

- `apps/web/tests/exam-builder.test.ts` — unit tests for every `lib/` helper.

Re-renders on a keystroke:

| Where you type | Before | After |
|---|---|---|
| Question modal | whole page: header, question list (every row), totals `reduce`, settings form, checklist, modal | the modal only |
| Settings form | whole page incl. every question row and `reduce` | page shell, settings form, checklist; question panel and rows skip (memo, same props) |
| Bank modal checkbox | whole page | page shell + bank modal; question panel skips |

## 3. Commands run (exact) and results

```text
apps/web> npx tsc --noEmit                                   → no errors
apps/web> npm run lint                                       → 0 errors, 178 warnings (all pre-existing, none in new files)
apps/web> npm run build                                      → fails before compiling: Turbopack refuses the node_modules junction to D:\lms (worktree setup, not this change)
apps/web> npx next build --webpack                           → ✓ Compiled successfully; /teacher/courses/[id]/exams/[examId]/builder built
apps/web> npm test                                           → 57 tests, 57 pass (16 new)
```

## 4. Behavior verified

Kept identical (by code review against the old page; covered by unit tests where pure):

- Same API calls in the same order: load (course, exam, questions, banks), updateExam, publishExam, closeExam, add/updateExamQuestion → media upload → re-fetch questions → getExam, deleteExamQuestion → getExam, reorderExamQuestions (reload on failure), getQuestionBank, importBankQuestionsToExam → reload.
- Same payloads (`toQuestionPayload`: update sends `model_answer: ''` to clear, create omits it; `toExamSettingsPayload`), same validation (blank question text is not saved; HTML `required`/`min`/`max` unchanged), same Arabic texts, alerts, confirm and feedback banner (success auto-hides after 3 s for settings).
- Same state lifetimes: the settings draft survives toggling student preview and is reset from the server on reload; the bank modal keeps the chosen bank and selection between openings; the editor starts from a fresh draft each opening.
- Preview and checklist still show the unsaved duration.

## 5. Not done / limitations

- **No browser run against a live API.** The page needs an authenticated teacher and a running API; a manual pass (add/edit/delete/reorder, images, bank import, settings save, publish/close, preview) is still needed.
- `ModelAnswerReleasePanel` (existing component, outside this task) still re-renders with the page shell when the settings form changes.

## 6. Discovered (new issues, not fixed)

- `npm run build` (Turbopack) fails in a git worktree whose `node_modules` is a junction to another checkout; `next build --webpack` works. Tooling only.
- The old page's media-upload fallback restored the question list from before the save if the re-fetch failed (`.catch(() => questions)`). Kept as is; it can drop the just-saved question from the list until the next reload.
- The bank modal shows the raw `question_type` key (e.g. `multiple_choice`) instead of an Arabic label. Kept as is.
- `moveQuestion` on a failed reorder reloads the page data, which flashes the full-page spinner. Kept as is.

## 7. Decisions needed

- The task suggested the settings form owning its own state. It is controlled by the builder hook instead, because the old page kept unsaved settings across the preview toggle (which unmounts the form) and the preview/checklist show the unsaved duration. Owning the state inside the form would change that behavior. Keep this, or accept the behavior change?

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-12 Status/Evidence)
- [ ] 04-capability-coverage-matrix.md — no capability change
- [x] changelog.md (PERF-12)
- [ ] openapi.yaml — no API change
- [ ] ADR — no architecture change
