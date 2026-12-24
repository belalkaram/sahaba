# ORG: simpler organization, academic cycle and the offline section

Date: 2026-12-24. Plan: `docs/plans/2026-12-24-organization-simplification-plan.md`. Decisions: OD-62 to OD-67.

## What was built

| Part | Result |
|---|---|
| Lessons | Opening and closing time per lesson enforced by the server; units in order when the teacher chooses; questions at chosen moments of the video with results per student |
| Teachers page | `/admin/teachers`: each teacher with subjects, sections and students; the management makes or moves a subject |
| Academic assistant | Reviews registration requests after a teacher allows it. Payment review is still delegated by the teacher only |
| Menu and homes | Sections with tabs; different homes for an independent teacher, an academy and a creator; public page link with a one-time window |
| Attendance | One window for manual, bulk and scan; no silent replacement; correction with a reason; short undo; sessions close by themselves; Riyadh times |
| Offline section | `/staff/offline`, `/staff/offline/assessments`: sessions of the day, moving a session, make-up, cash payment, paper homework and tests |
| Classes | Belong to a subject, have a capacity, and are archived instead of losing their attendance |
| Live classes | Can be ended; shown on their own line in attendance and reports |

## ORG-7: one place for modules (OD-68, after the release)

- `/platform/tenants`: the button «الصفحات والصلاحيات» opens `/platform/access?tenant=<id>` on that academy, with a way back. It shows only to accounts with `access.view`.
- «ترقية لمؤسسة» is a button of its own, for independent teachers only, for accounts with `tenants.manage`.
- Removed: the modules window, `PUT /tenants/{id}/modules` and `GET /platform/modules`. No migration; stored settings are unchanged.
- The address follows the academy picked, so a refresh stays on it. A link to an academy that is gone asks which one.
- Checked: the related API tests (71 in nine files, and the API document test), 140 web unit tests, types, design check, ESLint (0 errors), production build, the 6 browser tests of the access console (one new: open from the academies page, switch off, refresh, undo, upgrade, dead link), and both pages at 390 and 1440 px in light and dark. The whole API suite was not run again.

## Behaviour to know

- A session closes after its end plus the grace period (30 minutes unless the academy sets another). Expected students without a record are marked absent and the parents are told. Sessions that ended more than 24 hours ago close without absences or notices.
- Parents are told of a correction to absent or late only within 24 hours of the end of the session.
- Cash activates the subscription at once. It is for the owner, center admin and finance.
- Custom roles do not receive the new permissions by themselves.

## Limits

- Google Drive gives no playback time: questions there appear by elapsed time, not by exact position. Vimeo was not tried on a real video.
- Simultaneous recording relies on unique keys and row locks; it was not load-tested.
- The camera was not tried on a real phone in this phase.
- The cash form has no field for the subscription month.

## Checks

Local run on 2026-12-24:

- API: the whole suite, 783 tests in six parallel parts. 782 passed; the one failure was a test that expected a student to open the media library, which is now for staff only. It was updated and passes. One test was added afterwards (parents and corrections).
- Web: 147 unit tests, types, design check and ESLint (0 errors), production build.
- Browser, on the production build: 28 flow tests, and 400 page views (every portal, 390 and 1440 px, light and dark) for load errors, sideways overflow and accessibility. Three pages had accessibility faults (student home, public page editor, payment settings); fixed and run again.
- Deploy steps (`migrate`, `lms:migrate-tenants` twice, `lms:sync-roles`) on a copy of the local development data.

Not measured: number of queries per page against the previous release.
