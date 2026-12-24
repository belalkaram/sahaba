# Phase Report — DAC Dynamic access control (ADR-014)

**Date:** 2026-12-24
**Status:** VERIFIED locally. Not deployed: the rollout in section 9 needs the owner.
**Session scope:** DAC-0 to DAC-9. Sections 2 to 6 describe DAC-0 and DAC-1; section 9 onwards the rest.

## 1. Tasks

| Task | Status | Evidence |
|---|---|---|
| DAC-0 | IMPLEMENTED, owner review of the map pending | `docs/architecture/access-map.md` + `access-map.json`: 118 pages and 391 routes classified, no cycles. 10 pages and 94 routes marked unconfirmed |
| DAC-1 | VERIFIED locally | `PlatformTenantModulesTest`, `OpenExamAttemptExemptionTest`, `InstalmentTest`, `ExamAttendanceGateTest`, `AbacAuthorizationGateTest`, `TenantProvisioningTest`, `tenant-modules.test.ts`, `role-permissions.test.ts`, manual browser check |

| DAC-2 | VERIFIED locally | `AccessHardeningTest`, `RoleManagementApiTest` |
| DAC-3 | VERIFIED locally | `AccessRegistryTest`, `AccessGateTest` |
| DAC-4 | VERIFIED locally | `AccessPolicyApiTest` |
| DAC-5 | VERIFIED locally | `e2e/access.spec.ts` |
| DAC-6 | VERIFIED locally | `AccessPermissionSplitTest` |
| DAC-7 | VERIFIED locally | `e2e/access.spec.ts` for an organization, an independent teacher and a content creator |
| DAC-8 | VERIFIED locally | `access-pages.test.ts`, `access-model.test.ts`, `e2e/access.spec.ts` |
| DAC-9 | PARTIAL | verified locally; nothing is deployed |

## 2. What changed

- `TenantModuleService`: one place for the module catalog, the switch rules and the code-only sign-in rule. Used by the platform console, provisioning and `PUT /tenant/settings`.
- `OpenAttemptExemption` (called by `TenantModuleMiddleware`): a student finishes the exam already started while `assessment` is off.
- `InstalmentService`, `lms:notify-scheduled`: no suspension and no payment reminder while `billing` is off.
- `ExamAttendanceGate`: the attendance rule does not apply while `offline` is off.
- `TeacherCourseRule`: decides by permission scope, not by role name.
- Web: modules window reads the API catalog; roles page asks for the scope (`features/roles/`) and uses `roles.manage`.
- New endpoint: `GET /platform/modules` (platform.auth). No migration.

## 3. Commands run and results

```text
apps/api> phpunit (4 parallel parts, one database each) → 685 tests, 674 passed, 11 not passing (below)
apps/api> pint --test (changed files)   → pass
apps/web> npx tsc --noEmit              → pass
apps/web> npm test                      → 110/110
apps/web> npm run lint / lint:design    → 0 errors, 184 warnings / pass
apps/web> npm run build                 → pass
apps/web> playwright flows + segments   → 20/20 on a production build
```

The 11 are outside the files changed here, in code or tests last touched by b6f9446: `WaapiIntegrationTest` (7), `StudentCycleAndDialectTest` (1), `IntegrationGateTest` (1), `ReportsAnalyticsMeetingsR8Test` (1), `AcademyOperationsTest` (1). The first eight call helpers that do not exist; two expect the Vimeo address without its new privacy options; one reports a missing Arabic label for `platform.waapi.send`. The suite was not run on a clean checkout. They were fixed later in the same program: see section 10.

## 4. Behavior verified

| Before | After | Proof |
|---|---|---|
| The modules window had a fixed list without the parents portal; unknown names were ignored silently | API catalog; unknown names refused with 422 | `PlatformTenantModulesTest`, browser |
| Codes could be switched off while sign-in was by code only | Refused with a clear message, in both directions | `PlatformTenantModulesTest`, `InstalmentTest`, browser |
| Switching `assessment` off cut an exam in progress | The owner of the attempt answers until the time ends and can always hand in; everything else is closed | `OpenExamAttemptExemptionTest` |
| Overdue students were suspended and reminded while they could not pay | Neither happens while `billing` is off | `InstalmentTest` |
| Old attendance numbers blocked exams with `offline` off | The rule is paused, the setting is kept | `ExamAttendanceGateTest` |
| A permission with several scopes was granted without choosing one | Not granted until the scope is chosen | `role-permissions.test.ts`, browser |

## 5. Not done / limitations

- When `billing` is switched back on, the next daily run suspends everyone past due date + grace, including for the days they could not pay.
- `POST /tenants` still accepts code-only sign-in without the codes module.
- With `offline`, `online` or `assessment` off, session, meeting, homework and exam reminders are still sent.

## 6. Discovered (not fixed)

- The homework file download built its address with `/api/v1` twice. Fixed in DAC-9.
- "View as student" opens a page the portal guard refuses.
- 13 catalog permissions have no effect in the code; 81 routes are called by no web page.

## 7. Decisions needed

- May `/notifications`, `/admin/plan`, `/platform/tenants`, `/workspaces` and `/a/[slug]` be closed?
- `student.grades` now opens with `assessment` or `offline`. Does `parent.reports` also follow `parents`?
- A grace period after `billing` is switched back on?

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md
- [x] 04-capability-coverage-matrix.md rows: FR-TEN-005, FR-AUTHZ-004
- [x] changelog.md
- [x] openapi.yaml
- [x] ADR-014, OD-57 to OD-61

## 9. DAC-2 to DAC-9: what changed

- **Registry:** `config/access_registry.php`, 119 pages with their routes, permissions and dependencies. An unmapped page or route fails the tests. `lms:access:export` writes the web copy.
- **Gate:** `AccessGate` on every tenant and platform route; `ACCESS_GATE_MODE=enforce|report|off`. `lms:access:reset` is the emergency exit.
- **Policy:** `access_policies`, `access_policy_changes`, `platform_role_templates`; preview, apply with a version check, history, revert.
- **Permissions:** 113, with add, edit and delete apart; `RoleGrantGuard` is the only place that decides who may give what.
- **Screens:** `/platform/access`, `/admin/roles`, the access section in `/admin/users/{id}`. Guide: `docs/system-map/access-control-guide.md`.
- **Found while verifying and fixed:** a refused role change could save the new name and hidden pages; a support session given a role could have changed permissions; checkboxes with one label shared an id.

### Deploy order

1. Back up the database.
2. `migrate --force`, `lms:migrate-tenants`, `config:cache`, `lms:sync-roles`, `route:cache`. Run in this order on a scratch database without errors.
3. Start with `ACCESS_GATE_MODE=report`, read `access.refused` in the log, then `enforce`.
4. A queue worker must run: role templates reach the academies through the queue.
5. Between the upload of the code and `lms:migrate-tenants`, the renamed permissions answer 403.

## 10. DAC-2 to DAC-9: commands and results

```text
apps/api> phpunit (10 parallel parts, one database each) → 735/735
apps/api> pint --test (changed files)       → pass
apps/web> npx tsc --noEmit                  → pass
apps/web> npm test                          → 125/125
apps/web> npm run lint / lint:design        → 0 errors, 191 warnings / pass
apps/web> npm run build                     → pass
apps/web> playwright flows, segments, access → 25/25 on a production build
apps/web> playwright route-matrix           → 328/328 (every page, phone and desktop, light and dark, axe)
apps/api> scripts/verify-fast-path.php      → all checks passed
```

### Speed (local database, 60 requests per address, before = commit 1d61b0b)

| Request | Queries before / after | Median before / after |
|---|---|---|
| `/auth/me` | 7 / 7 | 82-91 / 86-104 ms |
| `/courses` | 8 / 8 | 89-102 / 87-97 ms |
| `/students` | 8 / 8 | 91-100 / 83-92 ms |
| `/dashboard/summary` | 4 / 4 | 82 / 75-82 ms |
| `/roles` | 4 / 4 | 111-129 / 103-108 ms |

- The differences between before and after are within the noise between two runs of the same code.
- One access decision: 0.04 ms median, 0.25 ms p95. `/auth/me` grew by 46 bytes compressed.
- About 55 ms of every request here is opening the tenant connection. With `DB_PERSISTENT=true` the same requests took 19-25 ms (`/roles` 51 ms). It exists since PERF-09 and stays off: turning it on in production is the owner's decision (RUNBOOK).

Lists used by pickers, with 2,000 students and 2,000 parents:

| List | Before | After (`?fields=options`) |
|---|---|---|
| Students | 1,308 ms, 8 queries, 2.65 MB | 313 ms, 4 queries, 0.67 MB |
| Parents | 1,276 ms, 6 queries, 2.62 MB | 203 ms, 4 queries, 0.52 MB |

The full lists are unchanged for other callers.

## 11. Remaining

- Nothing was run on production, and the production database speed was not measured.
- Second factor for platform accounts is not built; saving in the console asks for the password.
- (Closed 2026-12-24, OD-68) The older modules window and its route were removed; modules change only in the console.
- The public directory stays readable by API when its page is closed, (fixed 2026-12-24 for registration: a closure for the platform, an account type or one academy refuses the API too).
- Pickers still load every name; beyond a few thousand students they need search on the server.
- `/admin/users/new` adds subscribers only for a content creator.
