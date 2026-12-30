# TEN: full control over an academy from the platform console

Date: 2026-12-30. Decision: OD-70. Branch: `belal`.

## Why

The owner created two accounts from `/platform/tenants` and could not sign in to either.

| Account | What was found |
|---|---|
| `mariam` | Suspended: the API answers `403 TENANT_INACTIVE`, and the sign-in page did not say so in Arabic. It has to be activated |
| `mariam1` | Active. The exact reason cannot be proven from outside. The faults below could each cause it, and are fixed |

## Faults found and fixed

| Fault | Effect |
|---|---|
| Owner's email stored as typed, compared by letter case | Right details refused |
| Spaces at the edge of a password removed on creation, not on sign-in | Right details refused |
| A wrong password made the page forget the chosen academy | The next try could go to another academy |
| Refusals shown in English, or as a general error | Nobody could tell a suspended academy from a wrong password |
| No way to see or change an owner's sign-in details | A lost password had no way back |
| A support code of one academy was accepted in another; ending a support session left its token alive | Security. Both closed |
| Searches in capacity, directory and plans depended on letter case | Missing results |
| Payments page showed made-up fallback values and could not open a proof | Wrong information |
| A signed-in person of a deleted or suspended academy stayed on "could not load your session" | No way out. Now back to sign-in |

## What was added

- **«إدارة» on every row:** details, sign-in accounts (change email or password, add an owner), and removal.
- **Empty the data:** students, staff, subjects, exams, payments, files and the Google link go. Name, code, logo, plan, invoices and the owners' sign-in stay.
- **Delete the academy:** everything goes and its code is free again. The audit log stays.
- Both need the permission `tenants.delete` (super admin only), the academy's code typed by hand, and the password typed again. Both are audited. If emptying fails, the data is put back.
- After creating an account the console shows its sign-in link, code and email, ready to copy.
- The table is compact and fits a 1366 px screen without scrolling sideways.

## Checks

- New API tests: `PlatformTenantLoginTest` (8) and `PlatformTenantControlTest` (11) pass.
- Web: types, 149 unit tests and the design check pass.
- Full API suite: 811 of 812 passed; it finished after the release (PR 54). The one failure: ending a support session answered 500 for an academy without a database schema. Fixed after it; the 18 related tests pass, the full suite was not run again.
- Production build passes.

- Browser, against a separate local database: created an independent teacher (mixed-case email) and a school; signed in as the teacher in the browser, and as both owners through the API after emptying the teacher's account; wrong password; emptied and deleted the teacher's account; suspended the school and read the message; opened every console page.
- Every console read address was called as super admin and as support staff: support staff is refused what it has no permission for. `waapi/devices` answers 502 while WhatsApp is not set up.

## Homework files (TEN-2)

- **Fault:** `AssignmentController` stored and read files on the disk `tenant_private`, which `config/filesystems.php` never defined, so every upload answered 500. Older tests passed because `Storage::fake()` creates any disk it is asked for.
- **Fix:** `HomeworkFileStorage` keeps them on the private `local` disk in `tenants/{slug}/assignments/{assignment}`. No old files need moving: none could be saved.
- **Removal:** `TenantRemovalService` already removes every folder under `tenants/{slug}` except the logo, so it needed no code change; the test proves it with uploaded files.
- **Test:** `HomeworkFileStorageTest` does not fake a disk. It covers upload, download by the student and the teacher, refusal of a classmate, an outsider, another teacher and another academy, a failed save, emptying and deleting.

- **Checks:** `HomeworkFileStorageTest` (5) passes, and failed before the fix. Full API suite: 811 of 812 passed; the one failure was the support session above, and that test passes since its fix. Pint passes on the changed files. Not tried in the browser.

## Seats and capacity requests (TEN-3, OD-71)

- **Requests did reach the console** (`/platform/capacity`), but nothing pointed to them. The menu now shows how many wait, and the platform's main email is told when one is set.
- **Seats without a request:** add to the present number or set the whole number. The row is locked, so seats added here and by an approval at the same moment are both kept.
- **«مستخدم محذوف»:** academy accounts live in each academy's own schema, and the platform's log never looked there. It now does, for the page of entries shown. Staff are named; students and parents show as «مستخدم من المؤسسة», so their names stay in the academy. If an academy's schema cannot be read, its people still show as «مستخدم محذوف».
- **Checks:** `CapacityTest` (9) passes, with web types, 149 unit tests and the design check. Browser, on a separate local database: a school's request showed on the menu and the page; 50 seats added directly, then 20 by approval, gave 70; the school got both notices; the log named its owner. The notice mail was checked by test only.
- **Full API suite:** 815 of 815 passed. Production build passes.

## Showing on the platform, seats in the bar, transfers from Egypt (TEN-4, OD-72)

- **Fault:** `tenants.is_listed` decides who shows on the home page, but no screen could change it, so no academy could appear.
- **Checks:** `CapacityTest`, `TenantLandingSettingsTest` and `PublicShowcaseDirectoryTest` pass, with web types, 149 unit tests and the design check (now with the dialect check). Browser, on a separate local database: a teacher switched the page on and the super admin switched a school on, and both showed on the home page once its five-minute cache ended; the number showed with the Egyptian wording and not with the Saudi one; computer and phone widths.
- **Full API suite:** 819 of 819 pass, run just after the release (2026-12-30).
- **Limit:** an academy hidden by the super admin can show itself again. To stop that, close its public page in «الصفحات والصلاحيات».

## Known limits


- Videos already uploaded to Google Drive are not deleted. Their folder ids are kept in the audit entry.
- Deleting one assignment or course leaves its homework files on the disk until the academy is emptied or deleted.
- Part of the API side (creation and sign-in fixes, owners' details, emptying and deleting) reached production inside commit `3746dfc` (PR 53) before this verification ended. The console screens, the support-access fixes and the clear sign-in messages were not in it.
- No production data was changed by this work.

## One colour choice and a logo that shows (TEN-5, OD-73)

- **Colours did not reach the public page.** The settings page wrote to `tenants`, the public page read its own palette. `TenantLandingService::applyBrandColors` now writes both, and publish writes both colours back.
- **Colours were partly ignored.** The dashboard's buttons kept the platform green, and the public gradient never used the secondary colour (`deriveWorkspaceTheme`, `gradientBrand`).
- **The logo did not show.** Its address had no API host, so the browser asked the website for it. `Tenant::logo_url` is now the one source and `mediaSrc` completes it.
- **After an upload the settings form could be blocked** by the logo link field, which held a path that is not a link. The field now shows only when no file is uploaded.
- **The settings page crashed after a logo upload or delete.** Both answered with the raw tenant row. Every answer of `TenantCurrentController` now has one shape. Found by the browser trial after the first release, fixed in a second one.
- **Checked:** 819 API tests on the first release, then the 30 related ones on the fix; 153 web tests; `tsc`; design and dialect checks. In the browser: a wide logo uploaded, both colours saved, and the result seen in the dashboard (light and dark) and on the public page (desktop and phone).
- **Limit:** without `WEB_REVALIDATE_URL` and `REVALIDATE_SECRET` on the server, the public page shows a change after about a minute.

## Public contact and one button shape (TEN-6, OD-74)

- `PUT /platform/tenants/{id}` accepts `contact`; the overview returns it. No migration, no new setting.
- Accounts that already exist show nothing new until the super admin saves their contact once.
- About a hundred hand-styled buttons now use `buttonClasses`; chips, navigation items and choice cards were left as they are.
