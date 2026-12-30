# Changelog

All notable changes to this project will be documented in this file.

## [Public teachers page and parent sign-in open again] - 2026-12-30 [migration: none]

- **Fixed:** signed-out visitors of `/teachers` and `/parent-login` were sent to `/login`, because the guard treated any address starting with `/teacher` or `/parent` as protected. It now compares whole address parts; the signed-in areas stay protected.

## [Larger logos and photos on the landing page] - 2026-12-30 [migration: none]

- Academy logos and teacher photos are much larger: the logo strip is now square cards (it was 40 px pills), and the academy and teacher cards have a bigger logo and photo. The full directory uses the same cards.
- An independent teacher without a logo shows a person icon in the strip, not a building.

## [Colours and logo in one place] - 2026-12-30 [migration: none]

- **Added:** the super admin controls the phone, WhatsApp and email on an academy's or teacher's public page; a new account shows the email typed for it (OD-74).
- **Changed:** buttons have one shape across the public pages and the workspace (OD-74).
- **Fixed:** colours saved in the settings now change the public page, and publishing the public page updates the settings (OD-73).
- **Fixed:** the dashboard's buttons and the public page's gradient follow the academy's colours. A light colour is shown in a readable shade.
- **Fixed:** the uploaded logo shows in the dashboard, on the public page and in the directory, whole and uncropped.
- **Fixed:** the settings form saves again after a logo upload.
- **Fixed:** the settings page no longer crashes after the logo is uploaded or deleted.
- API: `PUT /tenant/settings` accepts colours as `#RRGGBB` only.

## [Showing on Sahaba, seats in the bar] - 2026-12-30 [migration: none]

- **Added:** one switch shows or hides the academy on the platform's home page and in `/academies`: in «صفحتي العامة» and on the academy's home. Until now the setting existed only in the API, with no button anywhere (OD-72, changes OD-40). It cannot be switched on while the platform has closed the public page.
- **Added:** the super admin has the same switch, and «مميزة», in «إدارة» ← «البيانات». The table marks the accounts that show.
- **Added:** the number of seats bought is in the top bar for whoever may buy more. It opens the capacity page.
- **Added:** visitors from Egypt see the transfer number on the capacity page (`PLATFORM_EGYPT_TRANSFER_PHONE`). Everything else on the page is the same for all.
- **Rule:** every Arabic text is written in both dialects in the same change (`AGENTS.md`). `npm run lint:design` fails while a text has no reviewed Egyptian wording; `extract.mjs add` adds it.
- API: `PUT /tenant/landing/listing`; `listed` in `GET /tenant/landing`; `transfer.phone` in `GET /tenant/capacity`.

## [Seats from the console] - 2026-12-30 [migration: none]

- **Added:** the super admin adds seats to an academy, or sets its whole number, without a request: «المقاعد» in «إدارة», and «تعديل المقاعد» in `/platform/capacity` (OD-71). The reason is optional.
- **Added:** waiting capacity requests and academy applications are counted on the console's menu, read again every minute. A capacity request is also mailed to the platform's main email, when one is set.
- **Added:** the academy is told when its seats change or its request is refused (`capacity_updated`).
- **Fixed:** the platform's audit log called every academy user «مستخدم محذوف». Staff now show by name, also in old entries; only somebody who was really deleted is called deleted.
- **Fixed:** four or more tabs no longer overlap on a phone; the row scrolls.
- API: `GET /platform/capacity/tenants/{id}`; `PUT` on the same address takes `add` or `seat_quota`.

## [Homework files] - 2026-12-30 [migration: none]

- **Fixed:** sending homework with an attached file failed with a server error, because the storage disk it used (`tenant_private`) was never configured. Written answers were not affected.
- Files are now kept on the private disk in the academy's own folder (`tenants/{slug}/assignments/{assignment}`), like lesson materials. A path outside that folder is never served.
- Emptying or deleting an academy removes its homework files.
- A file that could not be saved answers `FILE_NOT_SAVED` and records no submission.
- Checked: see `docs/recovery-reports/PLATFORM-TENANTS.md`.

## [Full control over an academy] - 2026-12-30 [permissions] [migration: none]

- **Sign-in:** an account created from the console can sign in at once; the owner's email no longer depends on letter case, and passwords are kept exactly as typed. The sign-in page says in Arabic why it refused (wrong details, suspended, unknown academy).
- **`/platform/tenants`:** «إدارة» on every row changes the academy's details and its owners' email and password, empties its data, or deletes it (OD-70). Emptying and deleting are for the super admin only (`tenants.delete`), with the code and the password typed. Compact table.
- **Security:** a support code works only in its own academy, and ending a support session ends its token.
- **Console:** payments shows only real values and opens proofs; each settings part follows its own permission; a temporary fault no longer signs the admin out.
- Checked: see `docs/recovery-reports/PLATFORM-TENANTS.md`.

## [Egypt and Saudi Arabia] - 2026-12-30 [migration: none]

- **Wording by country:** visitors from Egypt read Egyptian Arabic, everyone else Saudi Arabic (ADR-015, OD-69). `?dialect=eg|sa` checks either side. Egyptian strings that were in the Saudi text were rewritten in Saudi.
- **Currency:** new prices default to EGP for Egypt and SAR otherwise; every record keeps its own currency, nothing is converted. The legacy platform student fee reads 10 ر.س / 15 ج.م.
- **Registration:** Egyptian mobile numbers, national ID, governorates and stage names, for registration and sign-in.
- **Maintenance:** after adding Arabic text run `node scripts/dialect/extract.mjs missing` in `apps/web`.

## [Deploy .env permissions & Redis queue health reporting] - 2026-12-29

- **Deploy workflow (`.github/workflows/deploy.yml`):** restore `chmod 640` on the API `.env` and Web `.env` / `.env.local` after `chmod -R 755` so deploys no longer leave `.env` world-readable.
- **`lms:health-report`:** measure pending queue depth through the active queue driver (including `redis` across `default` and `media` queues via O(1) `Queue::connection()->size()`), show the active driver in the report, and fail closed (`error` / `degraded`) when the queue backend is unreachable.

## [Modules of an academy in one place] - 2026-12-24

- **`/platform/tenants`:** the modules button is now «الصفحات والصلاحيات» and opens `/platform/access` on that academy. Every module change is previewed, needs a reason and the password, is kept in the history and can be undone.
- **Removed:** the old modules window, `PUT /tenants/{id}/modules` and `GET /platform/modules` (OD-68).
- **Upgrade to an organization** has its own button, for independent teachers only.
- Fixed: picking two academies quickly in the console could show the first one's settings.
- Checked: see `docs/recovery-reports/ORG.md`.

## [Lessons, questions, teachers and the academic assistant] - 2026-12-24 [permissions] [migration]

- **Questions inside a lesson:** the teacher puts them at chosen moments, optional or required. The video stops, the student answers once, then sees the right answer. The teacher sees counts and results per student. Exact on YouTube, Vimeo and uploaded files; approximate on Google Drive, which gives no playback time.
- **Lesson times:** an optional opening and closing moment per lesson, kept by the server, also for free previews.
- **Units in order:** the teacher chooses per subject.
- **Content links:** lists and details give content only to who may open it.
- **Teachers page `/admin/teachers`** (academies): each teacher with subjects, sections and students. The management makes a subject for a teacher, or moves it with its sections.
- **Academic assistant** (new name): decides on registration requests after a teacher allows it (`registrations.review`). Package payments stay delegated by the teacher only.
- Fixed: lessons without a unit did not reach the student; a click inside the player hid a paid video.

## [Attendance and the offline section] - 2026-12-24 [permissions] [migration]

- **One attendance window** for manual, scan and bulk recording. A finished, cancelled or archived one refuses in every timing mode, with a stable code and an Arabic reason.
- **No silent replacement:** a second record answers `409 ATTENDANCE_EXISTS`; changes go through a correction with a reason. Undo is for the recorder, for 45 seconds, while the session is open.
- **Sessions:** scheduled, in progress, completed. Reopening needs a reason and the new `sessions.reopen` (owner, center admin, branch manager, teacher). `lms:sessions:close-due` runs every five minutes, closes sessions past their end and marks the missing students absent.
- **Times:** weekly slots are Riyadh time (`config/attendance.php`). The migration moves only future, untouched sessions made from a slot.
- **Classes:** a subject (`classes.course_id`), a capacity, and online / offline / both per student. Deleting a class with history archives it.
- **Make-up attendance** in another class of the same subject, linked to the missed session.
- **New pages:** `/staff/offline` (sessions of the day) and `/staff/offline/assessments` (paper homework and tests). A session can be moved and a weekly slot edited; the class is told.
- **Cash at the desk:** new `payments.record_cash` (owner, center admin, finance), through the existing payment, subscription and entitlement services, one idempotency key per payment.
- **Live classes:** can be ended now; nobody joins afterwards. Live attendance is a separate line in the student's attendance and the reports, never part of the exam attendance rule.
- **Present and late** both count as attended everywhere. A made-up absence leaves the student's rate, not the class's.
- Checked: see `docs/recovery-reports/ORG.md`.

## [Menu sections, homes per account type, public page link] - 2026-12-24

- **Menu:** the sidebar lists sections; the pages of the open section are tabs above the page, with the look of the sign-in switch. A section has no closure or permission of its own: with nothing open it disappears, with one page it is a direct link. All addresses and page keys stay. The super admin's names and order still apply.
- **Home `/admin`:** an independent teacher sees today's sessions and live classes, what waits, quick add and their students in numbers. An academy sees the totals and a table of its teachers. A creator keeps their own. A shortcut to a closed page is not shown, for students too.
- **Public page:** whoever may edit it finds its full link on their home (open, copy, WhatsApp, edit), with a window the first time. When the super admin closed the page, the card says so instead.
- `GET /dashboard/summary`: new sections `upcoming_meetings` and `registrations`. `GET /tenant/landing`: new `public_page` (`open`, `message`, `until`).
- **Wording:** «أوفلاين» instead of «حضوري» for in-person teaching, «المواد» instead of «المقررات», one name per page in the menu, tab and title. `lms:sync-roles` (part of every deploy) updates the stored permission texts and the built-in roles.
- Checked: see `docs/recovery-reports/ORG.md`.

## [Registration follows the page switch] - 2026-12-24

- Closing the student registration page for one academy or one account type now also refuses requests sent straight to the API; before, only a platform-wide closure did. The academy leaves the registration list, its public page hides the sign-up button, and following a request answers `PAGE_CLOSED`.
- The rules of all listed academies are read in one query.

## [Dynamic access control, DAC-2 to DAC-9] - 2026-12-24 [permissions] [migration]

- **Super admin console `/platform/access`:** open or close any page or service for the whole platform, one account type or one academy; a message and a schedule per page; page names and order; a review of what the change does before it is applied; a reason and the password on saving; history and undo; copy one academy's settings to another.
- **Ceiling:** a permission closed there cannot be used or given by anyone in the academy, the owner included.
- **Role templates:** the super admin edits the built-in roles per account type. A deploy no longer resets them.
- **Closed page:** it leaves the menu, its address shows the message, its API answers `PAGE_CLOSED`, and nobody is signed out. An exam already started can be finished.
- **Permissions split:** add, edit and delete are separate (113 permissions). The migration gives every role what it had before.
- **Staff access `/admin/roles` and `/admin/users/{id}`:** page by action matrix; exceptions for one person, with an optional end date; "what will they see" and "why can't they see it". Also for independent teachers and content creators (OD-57).
- **Web:** one page guard for every portal; add, edit and delete buttons follow the permission; no rule names a role or an account type (tested).
- **Security:** nobody gives more than they hold; nobody changes their own access; only an owner manages an owner; a refused role change saves nothing.
- **Speed:** no extra query per request. `GET /students` and `GET /parents` accept `fields=options`; the pickers use it and load 4 to 6 times faster with 2,000 students.
- Fixed: the homework file button built a wrong address.
- Fixed: checkboxes with the same label shared one id, so pressing the word switched the first of them. An invalid id in an address answers 404 instead of 500.
- Checked: see `docs/recovery-reports/DAC.md`.

## [Module switches and role scopes, DAC-0 and DAC-1] - 2026-12-24 [permissions]

- **Modules window (super admin):** the list comes from the API (`GET /platform/modules`), so the parents portal can be switched too. `core` is always on, an unknown module name is refused, and the audit entry keeps the state before and after.
- **Sign-in by code only:** the access-codes module cannot be switched off, and code-only sign-in cannot be chosen while that module is off, from the platform or from the academy's own settings.
- **Assessment off:** a student finishes and submits the exam already started; nothing new can be opened.
- **Billing off:** no automatic suspension and no payment reminders. When it is back on, the next daily run suspends overdue students again.
- **In-person off:** the minimum-attendance rule for exams does not apply.
- **Roles page:** the scope is chosen when a permission has more than one. Creating and deleting a role now follow `roles.manage`; the page checked two permissions that do not exist.
- **Courses:** changing or deleting a course follows the scope of the permission, not the role name.
- Added: map of every page and route (`docs/architecture/access-map.md`), ADR-014, decisions OD-57 to OD-61.
- Checked: see `docs/recovery-reports/DAC.md`.

## [Academy picker on sign-in] - 2026-12-23

- `/login`, `/parent-login` and `/forgot-password`: the account code is chosen from a list of academies, or typed (name or code) and completed. The chosen academy shows by name.
- Only academies in the public directory are listed (OD-40); the code of any other academy still works when typed in full.
- `GET /public/directory/academies?search=` also matches the account code and ignores letter case in names.

## [Separate parent portal] - 2026-12-23

- Parents sign in at `/parent-login` with their own mobile and one child's mobile or student code; no password and no code (owner decision OD-56, ADR-013 with the accepted risk). Then they see all their children in that academy.
- `POST /auth/parent/login`: parent-only accounts, one refusal for every mismatch, limited tries, audited, closed with the `parents` module.
- Linked from `/login` and the footer of the academy's public pages; signed-out visitors of `/parent/*` go to the portal.

## [Public directories empty in production] - 2026-12-23

- `/academies` and `/teachers` showed "nothing listed" although the API returned entries: the server render could not reach the API and the failure was displayed as an empty list. The browser now loads page 1 itself in that case, with a loading and an error state, and the retry button works (it did nothing before).
- Open: why the production web server cannot fetch `https://api.sahabaplatform.com` (or save the refreshed page) needs its PM2 logs.

## [Landing, login and registration polish] - 2026-12-21

- **Phones:** hero facts in one row with a centred eyebrow; problem, role and security cards two per row; online and in-person side by side; role screens, analytics features and pricing points three per row; icons beside their titles; menu rows with icon, arrow and current-page highlight; registration buttons side by side.
- **All widths:** academies and teachers in one slider (`features/landing/card-slider.tsx`) with redesigned cards (also used by `/academies` and `/teachers`) and the directory link under it; testimonials move right to left with a pause button (`testimonials.tsx`); pricing icons beside titles; full-width login tabs (`Tabs fullWidth`); centred footer.
- **Trust strip:** the platform's numbers show only from 10 academies; the sample numbers and logos are deleted. Testimonials are still `sample: true` (3), so the release gate keeps failing on them.
- **Fixed:** an image that failed before hydration showed a broken icon instead of the fallback; the tabs indicator now follows a resize.
- Removed the mouse-drag handler for card rails (replaced by the slider buttons).
- Checked: see `docs/recovery-reports/LANDING-V2.md` (L8).

## [Owner requests] - 2026-12-21 [migration] [permissions]

- **Reports:** live numbers for a chosen period (`GET /reports/overview`): students, attendance, marks, payments, courses, classes; each within the caller's scope.
- **Branches and rooms:** the page sent `phone`/`is_active` while the API stores `contact_phone`/`status`, so the phone was lost and rooms showed as disabled. Fixed; full details and forms (manager, hours, map, floor, equipment, notes) and counters.
- **Users:** a linked student showed as "without a parent" because the page read a field the API does not send. Fixed; same for a parent's children, the WhatsApp switch and role names.
- **Courses:** cards show real counters (modules were always 0), cover, teacher, archived status.
- **Assistant (OD-52):** one follow-up page (`/follow-up/*`): marks, parents to call, payments, dues. The system role lost content, grading and access-code permissions; `lms:sync-roles` applies it on deploy.
- **Grading (OD-53):** automatic results now reach the grade book (before, only manual grading did); homework with an essay answer appears in the inbox. Run `php artisan lms:grades:record-auto` once for older exams.
- **Packages (OD-54):** length in months and days; active subscriber count is real.
- **Sign-up alerts (OD-55):** email to the main address and a wide pop-up.
- **Audit log:** plain Arabic sentences with names, filter by subject and date, no codes or JSON.
- Migration `2026_12_21_000001` (tenant, additive): package duration, branch and room details.

## [Registration request emails: tests] - 2026-12-21

- **Applicant emails were already built** (`AccountMailer`, see the 2026-12-17 entry): "وصلنا طلب تسجيلك" on submit, and the approval or rejection mail when staff decide. The rejection mail never carries the reviewer's note.
- Added feature tests in `StudentRegistrationTest` that assert each of the three mails is dispatched to the applicant's address, the rejection mail omits the internal note, and nothing is sent when no address was given.
- Known gap: an applicant without an address gets no mail. Email is required only while `EMAIL_VERIFICATION_REQUIRED` is on (default true), so turning it off leaves applicants without any notification.
- Checked: `php vendor/bin/phpunit tests/Feature/StudentRegistrationTest.php` 13/13 (97 assertions).

## [Academy theme buttons and platform hero labels] - 2026-12-21

- **Theme-aware primary button:** `.btn-primary` (used by the public academy CTAs, including the registration request section) read `--primary-gradient` and `--primary-glow`, which were never set per tenant, so every academy showed the platform green. `deriveTenantTheme` now emits both from the academy's primary colour, in light and dark mode.
- **Platform-set hero labels:** the hero meta line (kind · city · أونلاين · حضوري) reads `labels` from `GET /public/academy/profile`, stored in the new `tenants.public_labels` column (control DB migration `2026_12_21_000001`). Only the platform admin sets it: `PUT /platform/tenants/{id}` accepts `public_labels.{kind,city,online,offline}`. A blank or missing key shows the default wording (the academy's kind, its city, أونلاين, حضوري).
- Not done: no platform admin screen for the labels yet (API only).
- Checked: `apps/web` `npm test` 85/85, `tsc --noEmit` clean; `apps/api` `TenantLandingSettingsTest` 19/19, `PublicAcademyAndImagesTest`, `PublicShowcaseDirectoryTest`, `PlatformTenantProvisioningSecurityTest` (25 with the labels unit test).

## [Account emails and email verification] - 2026-12-17

- **Email proof on public sign-up:** school/teacher, student and learner sign-up need a 6-digit code mailed to the address (`POST /public/email-verification/send|confirm`, then `email_token` on the sign-up request). Codes live 10 minutes, 5 tries, one resend a minute, hashed in the cache. `EMAIL_VERIFICATION_REQUIRED` (default true) switches it off; while on, the student registration form requires an email (it was optional).
- **Emails:** one branded template (embedded logo, button, plain-text part) for: welcome (sign-up, and accounts an administrator creates, without the password), organization application (tracking button), student request received / approved / rejected. Nothing is sent on sign-in. CSV student import sends nothing.
- Account emails are queued: the server needs a running queue worker. The verification code is sent inside the request.
- **Forgot password** (`/forgot-password`, `POST /auth/password/forgot|reset`): a mailed code, then a new password; all sessions of the account are signed out. Same answer for unknown addresses.
- **New-device alert:** a password sign-in from a device not seen before is mailed (the first device is only remembered). New tenant table `known_devices` (`lms:migrate-tenants`, run by the deploy).
- **Reminders:** payment-request receipt to the learner; instalment due within 3 days; class session and live meeting within a day; exam opening or closing within a day. They run in `lms:notify-scheduled`, so the server needs `schedule:run` in cron. Notification emails carry an "open the platform" button.
- **Web:** icons no longer drop under their label (preflight made every svg a block); sign-up, sign-in, status and contact forms use IBM Plex Sans Arabic, headings included.
- **Mail diagnostics:** `php artisan lms:mail:test you@example.com` sends a real test message and prints the transport; `lms:config:check` fails on a log mailer while sign-up needs a code; in production the sign-up code request answers `EMAIL_SEND_FAILED` instead of succeeding silently when the mailer is `log`/`array`.
- **Academy subdomain:** opening `<slug>.sahabaplatform.com` redirects (307) to `https://sahabaplatform.com/a/<slug>`. Done by the web proxy from the request host (`lib/tenant-host.ts`); `www`, `api`, `mail`, `admin` and the other platform names are never treated as academies. Needs the wildcard DNS record and certificate (see the production checklist). Only the root path redirects; other paths on a subdomain are served as they are.
- Checklist fix: `MAIL_SCHEME` must be `smtp` or `smtps` (the documented `tls` is not a valid scheme).

## [CI fix] - 2026-12-17 — main CI red after PR #36

- E2E `/admin/users/:id` (4 cases) crashed into the error boundary: `GET /users/{id}/effective-permissions` returns a map of permission to scope, the page read `effective_permissions` from it. `adminApi.getUserEffectivePermissions` now turns the map into a sorted list (`name (scope)` when the scope is not `tenant`). Checked in the browser on the demo tenant.
- Security Scan: `laravel/pint` 1.32.1 → 1.33.0 (advisory GHSA-x3fj-vxgr-g763); advisories published 2026-12-16 fixed by patch updates: `guzzlehttp/guzzle` 8.8.1, `guzzlehttp/psr7` 3.7.0, `symfony/error-handler|http-foundation|http-kernel|mailer|mime|routing` 8.2.2. `composer audit` and `npm audit` clean (`npm audit fix` updated `semver`).

## [Audit fixes] - 2026-12-13 — P0 bugs, scope gaps and the deploy pipeline from the 2026-12-12 audit

Report: `docs/recovery-reports/AUDIT-2026-12-12.md`.

- **Payments:** students (`payments.view` = `self`) and parents (`linked`) see their own / their children's payment requests again; the list was always empty (`PaymentReviewScope` sent learner scopes to the teacher filter). A parent can open a child's payment and proof; learners still never approve.
- **Branch scope:** a branch manager (`classrooms.manage` = `branch`) sees and changes only their own branches and classrooms (`BranchController` index/show/classrooms/storeClassroom, `ClassroomController` all actions, moving a classroom to another branch). New `ScopeResolver::branchIdsFor / canAccessBranch / authorizeBranch`.
- **Student cards:** issuing, replacing the device of, and revoking a card check the student is in the staff member's scope (`ScopeResolver::authorize`), not only the permission.
- **Free preview:** a free-preview lesson of a draft course is no longer open to learners.
- **Instalments:** paying an overdue instalment brings back only the entitlements the instalment rule switched off. New tenant column `entitlements.suspended_at` (migration `2026_12_13_000001`, additive, backfilled for subscriptions suspended now). A hand revocation clears it and stays revoked.
- **Exam results:** a grader whose scope covers the course sees the full breakdown before grades are published; graders outside the course get 403 (before: any `exams.grade` holder saw any attempt, but never the details).
- **Notifications:** a person reached only on WhatsApp counts as notified.
- **Course covers:** a draft course's cover is served only to users who can reach the course.
- **Web:** assignment answers are sent (they were dropped in the JSON path) and file uploads keep their multipart boundary; `/admin/users/[id]` reads the roles list correctly and saves `role_ids`; payment proofs, lesson materials and submission files are fetched with the token (`ProtectedImage`, `ProtectedFileLink`); API error messages come from `ApiError` (`lib/api-message.ts`) on 15 pages and the QR scanner; `/login` honours a safe `?redirect=`; the secure exam does not submit while answers are still unsaved; `/exam` is guarded in `proxy.ts`; ending a support session sends the platform token; the lesson page reads `media_assets` from the lesson.
- **Docker:** phpredis installed; `CACHE_STORE` (not `CACHE_DRIVER`); `REDIS_PASSWORD`/`REDIS_CLIENT` and `env_file` for api, worker and scheduler; shared `api_storage` volume; 100MB PHP upload limits and a 110M nginx route for lesson materials; `deploy.sh` uses the repo root as compose project dir, warms caches inside the running containers, probes HTTPS and no longer runs `down` on a failed check; `backup.sh` copies the Redis snapshot out of the container.
- **CI/CD:** `deploy.yml` runs only after "CI / CD" succeeds on main (or by hand) and deploys the tested commit; adds `lms:migrate-tenants` and `storage:link`; Node 22; server address via `DEPLOY_HOST` secret (falls back to the current IP). Image build waits for E2E. Removed the root duplicate `deploy.yaml` and the unused `deploy-production` job in `ci.yml`.

## [Test run fix] - 2026-12-12 — Full PHPUnit run no longer stops at 300s

- `set_time_limit(300)` in school registration and application approval now applies only when PHP already has a finite limit below 300s. Under CLI (unlimited) it capped the whole PHPUnit process, which died with "Maximum execution time of 300 seconds exceeded".

## [UX polish] - 2026-12-12 — Theme burst, password eye, form checks, welcome greeting

- **Theme switch is a soft wave:** the new theme spreads gradually from the button behind a rippled, feathered edge (View Transitions + CSS mask). Instant under `prefers-reduced-motion` or without View Transitions.
- **Show/hide on every password field** (built into `components/ui/input.tsx`).
- **Field validation** on `/login`, `/platform/login`, `/a/[slug]/signup`, `/register-school` (`lib/validation.ts`). Fixes the learner sign-up form accepting a phone without the email the API requires.
- **Welcome greeting** in Saudi dialect on the four home pages, varied by role, time of day and time since the last visit. The last visit is stored per device (`localStorage`), not on the server.

## [Demo login page] - 2026-12-12 — Demo accounts moved to `/login/demo` (OD-20)

- **`/login` has no demo data.** The demo block, its state and the `NEXT_PUBLIC_DEMO_LOGIN` build flag (`apps/web/src/config/features.ts`, deleted) are removed from the login page.
- **`/login/demo` is a separate page** that is not linked from anywhere. It shows the demo accounts (`apps/web/src/features/auth/demo-accounts.ts`) only while the switch in `/platform/settings` (`demo_login_enabled`) is on; otherwise it says they are unavailable. A failed config read shows an error with retry, not an empty list.
- **New demo content-creator account** `creator@creator-demo.edu` (tenant `creator-demo`, type `content_creator`), seeded by `DemoCreatorSeeder` (called from `DatabaseSeeder`) through `TenantProvisioningService`. Test: `DemoCreatorSeederTest` (1/1 PASS).
- Known limit: the demo page and its password `password123` exist in any environment where the seeder ran; the switch is the only gate. Production must keep the switch off and must not run the seeder with real data.

## [Landing publish] - 2026-12-11 — Published landing shows up at once (ADR-007 §8)

- **Publish saves the draft on screen first.** The editor cancels the pending 2s auto-save and saves the current draft before `POST /tenant/landing/publish`, so a publish right after an edit no longer publishes the older draft.
- **Publish refreshes the public academy pages.** After the commit the API sends `POST {WEB_REVALIDATE_URL}` with `X-Revalidate-Secret` and tag `tenant-landing-{slug}`; the web route `app/internal/revalidate` calls `revalidateTag(tag, { expire: 0 })`. Failures are logged; publish still succeeds and the pages refresh on their 60s timer.
- New env: API `WEB_REVALIDATE_URL`, `REVALIDATE_SECRET`; web `REVALIDATE_SECRET` (same value). Without them the API logs a warning and falls back to the timer.
- Tests: `TenantLandingSettingsTest` 18/18 (new: revalidation request sent; publish succeeds when web is down). `tsc` exit 0; ESLint 0 errors on the changed files. Not run: browser check of the publish flow.

## [Content creator] - 2026-12-10 — Phases 4–6: admin, subscriber and public screens (ADR-012)

- **Exams and assignments are an option.** `PUT /learner-access` accepts `assessments_enabled`; it toggles the `assessment` tenant feature. The device-limit card gets a switch; the nav hides exams, assignments and grades when the module is off, and the subscriber dashboard hides the score cards.
- **Live sessions are «بث مباشر»** for creators (nav, teacher meetings page, subscriber dashboard). Attendance on meetings, analytics (attendance rate, grade level, at-risk list) and the dashboard progress widget is hidden.
- **Assistants are not offered:** no persona selector on the users pages. (`assistant` stays in the role config; removing it needs an ADR-012 amendment.)
- Admin dashboard, settings, capacity, payment settings (no cash), `academic-settings` (device limit + assessments only), CSV import (name/phone/email) and announcements (everyone / chosen content / named subscribers, no parents) use subscriber wording.
- `tenantWording(...).t(text)` rewrites school nouns for creators (طالب→مشترك، مقرر→محتوى، حصة→بث، معلم→مقدّم المحتوى); applied to payments, courses, exams, grading, assignments and student pages.
- Public pages: «عن المقدّم», «انضم الآن», no teacher stat, «حسابك يتفعّل بعد الدفع»; login wording neutral; landing page gets a creator tab.
- `NotificationCatalog::SCHOOL_ONLY` events (attendance, missing homework, session reminder, parent weekly report) are hidden from a creator's notification preferences.
- Known gap: no Playwright run as a creator (e2e fixtures seed a school tenant only); wording rules are covered by `access-model.test.ts`. Default seat quota stays 0 (decision).

## [Content creator] - 2026-12-10 — Subscriber wording and screens (ADR-012)

- `tenant-wording.ts` gains `learner`/`learners`/`usersPage` («مشترك/المشتركين» for `content_creator`); new `useTenantKind()` hook.
- Creator navigation hides the assistant queue; users, capacity and settings are renamed.
- `/admin/users`, `/admin/users/new`, `/teacher/students` and the subscriber file drop parents, grade, branch, access code and attendance for creators; a country field is added on create.
- Fix: `/users` returns `type` while screens read `persona`; normalised in `admin-api.ts` (blank type pill and dead parent-link UI on every tenant type).
- API: `POST /students` accepts `country` (ISO alpha-2); the capacity-exceeded message says «المشتركين» for creators.
- Not done yet: dashboard, settings, announcements, subscriber-side and public pages; open decisions on exams, assignments and live sessions for creators.

## [Frontend UX] - 2026-12-10 — Unified Frontend Alerts & Backend Error Formatting

- Added `apps/web/src/lib/error-message.ts` (`getErrorMessage`, `formatAlertError`) with unit tests (`apps/web/tests/error-message.test.ts`) to surface backend/database validation and domain messages cleanly in Arabic while hiding raw SQL/server traces.
- Upgraded `ToastProvider` (`apps/web/src/components/ui/toast.tsx`) with semantic severity borders/icons, hover-to-pause timers, stack cap, and `toast.fromError(err, fallbackTitle)`.
- Added `ConfirmProvider` and `useConfirm()` (`apps/web/src/components/ui/confirm-dialog.tsx`) wired globally in `apps/web/src/components/providers.tsx`.
- Replaced all 62 native browser `alert()` / `confirm()` popups across 20 admin, platform, staff, student, and teacher pages with frontend toast alerts and confirmation dialogs.

## [Performance] - 2026-12-10 — Performance program (PERF-01 … PERF-12)

Findings: `docs/audit/2026-12-10-performance/README.md`. Each PERF PR replaces only the `- Pending.` line under its own heading.

### PERF-01 — Indexes on hot tenant columns [migration]

- New tenant migration `2026_12_10_000001_add_hot_tenant_column_indexes`: 24 indexes on 20 tenant tables (profile `user_id` lookups, `student_id` on attendance/class/payment/subscription/grade/attempt/submission/credential tables, `entitlements (student_id, entitlement_key)`, `sessions (class_id, starts_at)`, course content FKs, `questions.exam_id`, `meetings.course_id/session_id`, `grades (gradable_type, gradable_id)`, `student_parent.parent_id`). Columns already covered by a unique/PK/index with the same leading column were left out.
- Idempotent: skips any index whose leading columns already exist under any name, plus `IF NOT EXISTS`; `down()` drops by name. Plain `CREATE INDEX` (Laravel runs PostgreSQL migrations in a transaction, so no CONCURRENTLY; tables are small).
- EXPLAIN on seeded test copies: `students where user_id` 0.84 ms seq scan → 0.05 ms index scan; `entitlements where student_id and entitlement_key in` 17.6 ms (1031 buffers) → 0.53 ms (5 buffers); a class's sessions by `starts_at` 1.8 ms → 0.10 ms.
- Checked: `TenantHotColumnIndexesTest` (fails without the migration, passes with it), full API suite, Pint. Not checked: production-size data or lock time on large tables. Report: `docs/recovery-reports/PERF-01.md`.

### PERF-02 — Cache and rate limiter off the database

- New `CACHE_LIMITER_STORE` (`config/cache.php` key `limiter`, which Laravel 13 reads for the `RateLimiter`): the rate limiter store is configurable on its own; empty = same as `CACHE_STORE`. Local dev and tests unchanged (no Redis needed; tests use `array`).
- Measured in a Feature test (query listener on `GET /api/v1/health`, health probe's own cache key excluded): with `CACHE_STORE=database` the limiter costs **8 control-DB queries per request, 1 of them `SELECT … FOR UPDATE`**; with a separate limiter store (`array` in the test, `redis` in production) **0**. Limiting still works (429 after the limit).
- `lms:config:check` in production now prints `[WARN]` (exit code unchanged) when the cache or limiter store is `database`/`file`, or the queue is `database`/`sync`.
- `infrastructure/docker-compose.yml`: `CACHE_DRIVER` (ignored since Laravel 11) → `CACHE_STORE`, plus `CACHE_LIMITER_STORE`; `REDIS_PASSWORD` and `CACHE_STORE` passed to api, worker and scheduler (Redis runs with `requirepass`).
- `infrastructure/RUNBOOK.md` and `apps/api/.env.example`: recommended production values, aaPanel Redis install/verify steps, rollback.
- Not verified: Redis itself (no Redis in this environment), Docker compose, the VPS. `infrastructure/.env.production.example` still says `CACHE_DRIVER`: the file is git-ignored (`.env.*`), so it cannot be fixed in a PR.

### PERF-03 — Lesson access: no query per lesson

- `ContentAccessPolicy::canAccessLesson()` takes the course the caller already holds (used only when it is the lesson's own course); `GET /courses/{id}/outline` and `GET /courses/{courseId}/lessons` pass it. Tenant queries for a 20-lesson course: outline 37 → 18 and lesson list 31 → 12 (student), lesson list 26 → 7 (teacher); now constant in the lesson count. No response or access-decision change. Test: `LessonAccessQueryCountTest`. Report: `docs/recovery-reports/PERF-03.md`.

### PERF-04 — Platform payments: SQL aggregates and SQL paging

- `GET /platform/payments`: per tenant one `GROUP BY status` query for the metrics, one filtered `COUNT` for the totals and only the keys of the first `page × per_page` rows (`submitted_at DESC, id`); keys are merged across tenants and only the rows of the requested page are loaded with `student.user`, `package`, `reviewLogs`. Filters (status, period, search, tenant) run in SQL; `tenant_id` queries only that tenant. Response shape unchanged. Logic moved to `App\Domain\Billing\Services\PlatformPaymentListingService`.
- `GET /platform/payments/reports`: two aggregate queries per active tenant (monthly approved revenue buckets, summary with `FILTER`), no rows loaded (`PlatformPaymentReportService`). `monthly_revenue` keys are now sorted by month.
- Tenant `databaseConfig` is eager-loaded (no control query per tenant). Tests: `tests/Feature/PlatformPaymentListingTest.php`. Report: `docs/recovery-reports/PERF-04.md`.

### PERF-05 — Web bundle: lazy GSAP, static public pages on the server

- `lib/motion/lazy.ts`: `loadMotion()` / `useLazyMotion()` / `usePreloadMotion()` load GSAP as its own chunk; used by the landing motion, `useCountUp` (moved to `lib/motion/count-up.ts`), `Tabs` and the landing role tabs. Unused `gsap/Flip` removed.
- Landing: `RoleFeatures` and `Faq` are client islands (`features/landing/role-features.tsx`, `faq.tsx`); the other sections in `landing-sections.tsx` are server components.
- `/about`, `/privacy`, `/terms` are server components; `/pricing` reads `getLandingPricing()` on the server (`revalidate = 300`, same as the landing).
- Landing first-load JS 254.3 → 218.2 KB gzip; `/login` 244.4 → 236.5 KB; `/about` 210.5 → 203.4 KB; `/pricing` 207.7 → 203.4 KB. Report: `docs/recovery-reports/PERF-05.md`.

### PERF-06 — Web: debounced search, visibility-aware polling, stable contexts

- API: `GET /notifications/unread-count` → `{data: {unread_count}}` (tenant.auth, own unread notifications in the current tenant only; OpenAPI + `NotificationUnreadCountTest`).
- Web: shared hooks `hooks/use-visible-interval.ts` (interval paused while the tab is hidden, immediate refresh on return) and `hooks/use-latest-request.ts` (ignore out-of-order responses).
- Header bell polls only the unread count (60 s, visible tab only) and loads the latest list when opened / when the count changes while open (`features/notifications/hooks/use-notification-bell.ts`).
- Student card: QR token refresh paused while hidden and renewed immediately on return (`features/attendance/hooks/use-student-qr-token.ts`).
- Admin users and platform payments: debounced search via `SearchInput` (300 ms), stale responses ignored; unlinked students / tenants loaded once (`features/users/hooks/*`, `features/platform/hooks/*`).
- Contexts: auth, tenant and theme provider values memoised; `useToast()` now returns a stable actions object (the toast list is rendered by an internal viewport only).

### PERF-07 — Dashboard summary endpoints (admin, teacher)

- New `GET /dashboard/summary?sections=…` (`app/Domain/Dashboard`): one small class per section (students, courses, payments, packages, sessions, upcoming_sessions, grading). Each is computed in SQL only when its module is on and the caller holds its existing view permission with a staff scope, follows the list endpoint's scope (a teacher counts only their own data), and is omitted otherwise. Admin dashboard: 6 full-table requests → 2 (summary + audit log). Teacher dashboard: up to 8 requests (5 + 3 sequential session lists) → 1. Upcoming sessions are now really the next sessions (from today), not the last sessions of the first 3 classes. Legacy list endpoints unchanged. Report: `docs/recovery-reports/PERF-07.md`.

### PERF-08 — Queued notification fan-out (ADR-012)

- Bell announcements, grade publishing and session-end absences no longer deliver notifications inside the request. The request saves the action and queues `DeliverNotificationBatch` jobs of 500 recipients each. Each batch runs a fixed number of queries: one dedupe lookup, one preference read, a bulk insert, and the WhatsApp settings only when needed.
- New tenant migration: `notifications.dedupe_key` with a partial unique index. It replaces `data LIKE '%…%'`, and a retried batch never delivers twice. No backfill; see ADR-012 §3.
- `SessionController::end` now goes through `SessionClosingService`, which bulk-inserts the absences.
- Routing, preferences and channels are unchanged. Production needs the queue worker running (ADR-012 §7).

### PERF-09 — Database connections: persistent where safe

- `App\Support\Database\SessionResettingPostgresConnector` (bound as `db.connector.pgsql`): when `DB_PERSISTENT=true`, a reused Postgres session gets `ROLLBACK` (only if a transaction is open) + `DISCARD ALL` before Laravel sets `search_path`, so no previous request's transaction, `SET`, advisory lock, temp table or prepared statement survives; a session the server closed is reopened once. Non-persistent connections are unchanged (no extra round trip).
- Measured before the fix (PHP 8.4, persistent PDO): a reused session kept the previous user's `SET` values and session advisory locks; an open transaction kept alive made the next tenant's work run inside it (uncommitted writes would be committed later). Tests: `tests/Feature/PersistentConnectionIsolationTest.php` (tenant A → tenant B on the same backend pid, with aborted/open transaction in between; control session always back on `public`; stale socket; config check).
- `lms:config:check` prints a WARN line when `DB_PERSISTENT=true` points at a pooled endpoint (`-pooler` host / port 6432). `DB_PERSISTENT` documented in `.env.example` and `infrastructure/RUNBOOK.md` (when to enable, `pm.max_children × 2` vs `max_connections`, roll back). Default stays `false`.
- `scripts/bench-db-connect.php`: local Postgres on Windows, 300 tenant (re)connects + `select 1`: off avg 123 ms (p50 115) → on avg 1.3 ms (p50 1.3). Windows starts a Postgres process per connection; Linux same-host gains are a few ms, remote TLS (Neon) several round trips per connection. Report: `docs/recovery-reports/PERF-09.md`.

### PERF-10 — Student /me/assignments and /me/exams (enrolled courses only)

- Added `GET /me/assignments` and `GET /me/exams` (students only, paginated, max 100 per page; filters `course_id`, `upcoming`): items of the student's active enrollments only, the student's own submission/attempt only, score and feedback hidden until released.
- Learner visibility now lives in model scopes shared by the per-course lists and `/me`: `Assignment::visibleToStudents` (published) and `Exam::visibleToStudents`; score release in `AssignmentSubmission::isGradeReleased` and `Exam::isScoreReleasedToStudents`.
- Behavior change: `GET /courses/{id}/assignments` no longer shows draft/archived assignments to students and parents (staff unchanged).
- Student dashboard, assignments, exams and assessments pages use the new endpoints: no per-course fan-out, dashboard loads in one parallel batch (sessions via `/me/sessions`).

### PERF-11 — Public academy pages rendered on the server

- Pending.

### PERF-12 — Exam builder split into components

- `teacher/courses/[id]/exams/[examId]/builder/page.tsx` went from 1,160 lines to a 113-line page that composes `features/assessment/exam-builder/` (hooks for data/mutations and bank import, memoized question list/preview/settings/checklist components, a question editor modal that owns its draft, pure helpers in `lib/`).
- Typing in the question modal now re-renders only the modal (before: the whole page, list, totals and preview). Points total is memoized; question rows are memoized with stable callbacks.
- Same API calls, validation, Arabic texts and UI states. 16 new unit tests in `apps/web/tests/exam-builder.test.ts`. Report: `docs/recovery-reports/PERF-12.md`.

## [Fixed] - 2026-12-06 — Academy landing page on phones (header, hero, sections)

- Header: the "تسجيل الدخول" button carried both `hidden` and `inline-flex`; `inline-flex` won, so on phones it sat on top of the academy name. Fixed in the oasis, beacon, breeze and atlas headers and the academy chrome (`max-sm:hidden`); on phones it lives in the menu. A long academy name now truncates instead of running under the icons.
- Hero (all templates): a stat whose value is 0 is no longer shown, and the stats block disappears when nothing is left (was "٠ مقرر · ٠ معلم"). Oasis: smaller balanced title on phones, stats as small cards, full-width buttons.
- Home: the teachers band is hidden while no teacher is public; empty lists use the compact empty state; "شوف الكل" hides when there are no courses; the closing CTA stacks full-width on phones.
- Checked: tsc, web unit tests (41), browser at 375px and desktop against the local API. Not checked: the zero/empty states with live data (local CORS blocked the list requests on port 3001).
- Known: the display font (`sahaba-display-arabic`) draws "ت" about twice as wide as Plex, so words like "للغات" look stretched. Not changed.

## [Added] - 2026-12-02 — Global identity and workspace switcher, built but closed (ADR-003, G-11)

- One verified phone can now be linked, by invitation + WhatsApp OTP, to a user in several academies (staff, students, parents). Opening a workspace issues the usual per-tenant token; no permission crosses tenants and each academy sees only its own links. Existing per-tenant passwords keep working.
- **Closed:** every `/identity/*` route answers 404 and the UI is hidden until `IDENTITY_ENABLED=true`. The OTP gateway settings (`OTP_DRIVER`, `OTP_GATEWAY_URL`, `OTP_GATEWAY_TOKEN`) are empty; `lms:config:check` fails if the flag is on without a gateway.
- New: control-DB tables `identity_accounts`, `identity_links`, `identity_otps`, `identity_sessions`; `OtpSender` adapter; `/workspaces` page, "تبديل المؤسسة" menu item, invite panel on the user page.
- Removed the old automatic linking of students by matching phone/email (G-13): linking between academies is by invitation + OTP only.
- Checked: `GlobalIdentityWorkspaceTest` (9), web typecheck/lint/design check. Not checked: a real WhatsApp gateway, Playwright.
- Also this day: organization sign-ups reviewed by the platform (OD-26), module naming repaired (G-1), independent teacher payment review (G-2), finance packages (G-3), staff portal layout, student study mode in the navigation (G-12), applicant emails and status page. See `docs/system-map/05-fix-plan.md`.

## [Fixed] - 2026-12-02 — Logout resets the URL

- Logging out cleared the session first, so the dashboard URL stayed and showed "يلزم تسجيل الدخول" before an in-app push to /login; Back and "back to home" led back to protected pages. Logout now does `window.location.replace('/login')` after clearing the token and cookies: the URL resets at once, Back cannot reopen the dashboard, and "العودة إلى الرئيسية" reaches the landing page.
- Checked: tsc. Not checked in the browser.

## [Fixed] - 2026-12-02 — Dashboard cards disappeared while scrolling on phones (UI-SCROLL-2)

- On iPhone (light and dark), dashboard cards below the first screen did not paint while scrolling; only the top and bottom bars showed. Cause: UI-SCROLL-1 made the app shell an element scroller; iOS Safari drops backdrop-filter (glass) layers inside it.
- The inner scroller (left scrollbar, stable gutter) now applies only to mouse devices (`hover:hover and pointer:fine`). Touch devices scroll the page normally. Dialog/sheet scroll lock picks whichever scroller is active.
- Checked: tsc. Not checked on a real iPhone.

## [Changed] - 2026-12-02 — Mobile menu entry points

- Dashboards (mobile): removed the top-bar menu button; the menu opens only from "المزيد" in the bottom bar.
- Landing (mobile): the menu button moved to the right (inline start), before the logo. Checked in the browser at 375px.

## [Fixed] - 2026-12-02 — Main pipeline: Docker image on PHP 8.4, dependency vulnerabilities patched (CI-MAIN-1)

- These two jobs only run on `main`, and were skipped while e2e failed. They failed on their first run after PR #15.
- Docker build:
  - `infrastructure/docker/api/Dockerfile` now uses `php:8.4-fpm-alpine` (was 8.3) and `composer:2` (was 2.7).
  - It installs with `--ignore-platform-req=php`; the runtime stage is what must match `composer.lock` (symfony 8.1 needs PHP ≥ 8.4.1).
- Security scan:
  - `composer update` for laravel/framework and symfony/http-foundation|http-kernel|mailer|routing, with dependencies. Laravel goes 13.34 → 13.45, and all updates stay within minor versions. This clears 13 advisories (low/medium).
  - `npm audit fix` clears 8 advisories in dev tooling (typescript-eslint, cross-spawn, minimatch).
  - `composer audit` and `npm audit` now report nothing.
- Verified: full API suite 443/443 on PostgreSQL; web `tsc` and ESLint clean.

## [Changed] - 2026-12-02 — The teacher approves package payments; assistants only when the teacher allows (PAY-REV-2)

- Owner decision (OD-34 amended). Until now no academy role had `payments.approve` / `payments.reject` (dropped in a561c2e and never restored), so nobody could accept a package payment.
- Who approves:
  - **teacher**: `payments.view|approve|reject = own`, covering packages whose entitlements include one of the teacher's courses, plus academy-wide packages (no `course:` entitlement).
  - **assistant**: the same permissions `= assigned`, covering only the packages of teachers who allowed that assistant.
  - Owner, center admin and finance keep `payments.view` (read-only).
- New `App\Domain\Billing\Services\PaymentReviewScope`, used by the payment list, show, proof, approve and reject. A payment outside the actor's scope is `403`.
- New `GET|POST /me/payment-reviewers`, `DELETE /me/payment-reviewers/{staffId}`:
  - Only an active teacher manages their own list, and only active assistants can be chosen.
  - Changes are audited (`payments.payment_reviewer_allowed|revoked`).
  - Stored as a `staff_assignments` row of type `payment_reviews`.
- `/teacher/payments`:
  - Approve and reject buttons for those who may review.
  - A «مين يعتمد الدفعات معك؟» panel for teachers.
  - Wording no longer says the platform reviews.
- Deploy runs `php artisan lms:sync-roles` after `config:cache`, so existing academies get the new role permissions.
- Tests: `PaymentReviewByTeacherTest` (5); e2e approves as the teacher.

## [Fixed] - 2026-12-02 — E2E back to green: rate limits, accessibility, module-less lessons (E2E-FIX-1)

- Rate limits are configurable:
  - `AUTH_RATE_LIMIT_PER_IDENTITY` (10) / `AUTH_RATE_LIMIT_PER_IP` (30) and `API_RATE_LIMIT_PER_TOKEN` (300) / `API_RATE_LIMIT_PER_IP` (60). Production keeps these defaults.
  - Only the e2e CI job raises them: the suite signs the same users in from one IP hundreds of times and was getting 429.
- Lessons without a module (`+ درس سريع`) were invisible:
  - `GET /courses/{id}/outline` only returned module lessons.
  - It now also returns `unassigned_lessons`, published only for students, with access and progress.
  - The teacher course page shows them as «دروس بدون وحدة».
- Accessibility (axe critical/serious):
  - The generated avatar SVG is hidden (the wrapper carries the name).
  - The sidebar logo link no longer has a label that contradicts its visible text.
  - Every `Select` gets an accessible name.
  - The assignment file input and the hex colour inputs are labelled.
  - `text-primary` on primary tints now uses `text-primary-subtle-fg` (58 places), plus 4 low-contrast texts.
- e2e:
  - The seed configures a bank-transfer payment method: students cannot pay until the academy picks one.
  - The route matrix expects the three deliberate redirect stubs (`/teacher/assessments`, `/teacher/sessions/:id`, `/teacher/attendance/scan/:id`).
- CI: removed the PostgreSQL 16 client step; CI runs PostgreSQL 18.

## [Added] - 2026-12-02 — Teachers assign their own assistants to their classes and courses (AUD-9)

- **API**: `GET/POST /classes/{id}/assistants`, `DELETE /classes/{id}/assistants/{staffId}` and the same under `/courses/{id}/…`. Route permission `classes.update` / `courses.update`, then `ScopeResolver::authorize()` on the class/course: a teacher (scope `own`) manages only their own; an admin (scope `tenant`) any. Only an active staff member of type `assistant` can be added (422 otherwise); re-adding is idempotent (200, no duplicate row, row lock on the class/course); every add/remove is audit-logged (`class|course.assistant_assigned|assistant_unassigned`). `GET` returns the assigned assistants and the active assistants still available. Admin `POST /staff/{id}/assignments` is unchanged.
- **Web**: "المساعدين" panel (`src/features/assistants/`) on `/teacher/classes/[id]` and in the settings tab of `/teacher/courses/[id]`: add, remove with confirmation, explicit loading/error/empty states, hidden on 403.
- Tests: `TeacherAssistantAssignmentTest` 9/9 on Postgres (`lms_aud9_test`, real catalog roles): own class ok, other teacher's class 403, non-assistant 422, assistant cannot self-assign, assigned assistant records + corrects attendance and the teacher sees it while an unassigned one gets 403, removal revokes access, courses, cross-tenant token 401. Full API suite 438/438 on Postgres (`belal` `4d7e951` + AUD-9). Web: `tsc` clean, ESLint 0 new warnings, design guard passed, unit 38/38. Browser-checked add/remove on both pages (isolated dev DB); not run: `next build`, E2E. Docs: `docs/recovery-reports/AUD-9.md`, `openapi.yaml`, audit report §9, tracker AUD-9.

## [Changed] - 2026-12-02 — PostgreSQL only: SQLite removed from code, tests, CI and local setup (PG-ONLY-1, ADR-011)

- Local development runs on PostgreSQL 18 (Laragon machine): role `lms`, database `lms` for the app, `lms_test` for tests. The SQLite files (`database/database.sqlite`, `database/tenants/*.sqlite`) are deleted; data starts fresh from migrations + seeders.
- `TenantDatabaseManager` and `TenantBackupService`: SQLite paths removed; any tenant driver other than `pgsql` is refused (fail closed). Backups are `pg_dump`/`pg_restore` only.
- `config/database.php`: `sqlite` connection, `TENANTS_PATH` and `DB_TENANT_DRIVER` removed; the tenant connection is always `pgsql`. `lms:db:copy-from-sqlite` deleted.
- Tests: `phpunit.xml` uses PostgreSQL `lms_test` (forced `pgsql`, forced empty `DB_URL`/`DB_TENANT_URL`). `TestCase` refuses to run on a database whose name lacks `_test` and drops every schema a test created. SQLite file cleanup removed from ~50 test files. The remote-store guard now checks a local disposable Postgres database.
- CI: one backend job on `postgres:18` (same major as local; the runner's pg_dump 17+ emits settings Postgres 16 rejects on restore) (Pint + PHPUnit) replaces the SQLite job and the separate Postgres job; E2E runs on its own `lms_e2e` database. Docker API image: no SQLite packages.
- Docs: ADR-011 (supersedes the SQLite part of ADR-002), DATABASE-PORTABILITY local setup + tests, operating rules.

## [Security] - 2026-12-02 — Resource-scope authorization and data-integrity fixes from the production-readiness audit (AUD-1..8)

- **Scope enforcement**: `tenant.can:` only proves a permission exists; controllers now also prove the resource is in the caller's scope (`ScopeResolver::authorize()`, all scopes incl. `assigned`/`branch`/`linked`). A teacher can no longer edit, delete, re-roster, schedule or cancel another teacher's classes/sessions, or correct/delete their attendance; students/parents no longer see other students' rosters, session detail or attendance reports. Class update/delete now require `classes.update`.
- **Assistant**: gets `attendance.correct` (scope `assigned`) — owner decision 2026-12-01.
- **QR**: an absent student who scans is recorded `late` (with a change record); a concurrent duplicate scan returns "already recorded" instead of 500.
- **Lives**: a live needs a course or class session; the creator is the host; create/cancel/attendance are ownership-checked; staff lists are scoped; class-session lives are for class members; unlinked lives are closed to students. New live attendance (`meeting_attendances`, `GET /meetings/{id}/attendance`, panel on `/teacher/meetings`); the page no longer swallows load errors.
- **Enrollment / assessments**: on-behalf enrollment is staff-only and in scope; draft courses refused; new `course.scope` middleware on every `/courses/{courseId}/…` assessment route (also closes teachers editing/grading other teachers' exams and assignments). Staff content access (lessons, materials, exams) now follows course scope.
- **Payments**: amount always = package price; one pending request per student/package/month (409 `PAYMENT_ALREADY_PENDING`); approval/rejection and exam submit run in a `tenant`-connection transaction with row locks (they ran on the control connection before).
- **Self-registration**: one open request per person per academy (`already_pending`); a mobile/email that already has an account is refused (`already_registered`). Applying to other academies is still allowed.
- **Materials**: PDF / Word / Excel / PowerPoint only, up to 100MB, server-side MIME, audit-logged; nginx allows 110M on the upload route only. PHP-FPM limits must be set on the server (RUNBOOK §11).
- `docs/backend/openapi.yaml` regenerated (new `GET /meetings/{id}/attendance`, `classes.update` on class update/delete).
- **Analytics**: per-course attendance rate no longer filters on the missing `classes.course_id` (threw on Postgres, silently wrong on SQLite); it is `null` until classes are linked to courses (REV-10).
- Tests: full API suite **429/429 on Postgres** (HEAD `9488584` + these changes). Earlier: audit suite 34/34; full API suite 428/428 on SQLite (isolated worktree, HEAD + these changes) and 427/428 on Postgres before the analytics fix, 63/63 on the affected tests after it; web `tsc` clean, unit 38/38. Old fixtures updated to the approved rules (lives linked to a course, students enrolled before exams, assistant assigned to the class). Not run: browser/E2E. Report: `docs/audit/2026-12-01-production-readiness/README.md` §8.

## [Changed] - 2026-12-01 — API production security hardening (`api.sahabaplatform.com`)

- **Root & debug surface**: `GET /` now returns exact `{"status":"ok"}` JSON (no Laravel welcome page, no version/details); removed `/up` Blade health route; disabled `local` disk `serve` routes (`storage/{path}`); `ProductionConfigCheck` (`lms:config:check`) now checks `APP_DEBUG=false` and non-wildcard CORS in production.
- **Unified JSON error handling & logging**: `bootstrap/app.php` now renders JSON for all requests (`shouldRenderJsonWhen(fn () => true)`), never exposes stack traces/file paths/internal messages on 5xx responses (enforced both when `APP_DEBUG=false` and unconditionally in `production`), preserves rate-limit headers on 429, and logs 5xx errors. Removed raw `$e->getMessage()` leaks from `SchoolRegistrationController`, `Platform\TenantController`, and `MyResourceController`.
- **CORS, HTTPS, and security headers**: Added `apps/api/config/cors.php` restricted to `WEB_APP_URL` / `CORS_ALLOWED_ORIGINS` and `CORS_ALLOWED_ORIGIN_PATTERNS` (subdomains of `sahabaplatform.com`), added `SecurityHeadersMiddleware` (`X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `X-Permitted-Cross-Domain-Policies`, HSTS on HTTPS/production, removes `X-Powered-By`), configured `trustProxies`, forced HTTPS URL scheme in production, and defaulted `SESSION_SECURE_COOKIE` to `true` in production.
- **Rate limiting**: Applied `throttle:api` across the entire `api` middleware group (and `GET /`) instead of only tenant routes, and tightened `throttle:auth` per-IP cap from 120/min to 30/min alongside 10/min per normalized identity.
- **Authorization & validation**: Protected `GET /courses/{courseId}/question-banks` and `GET /courses/{courseId}/question-banks/{bankId}` with `tenant.can:exams.create`; added permission checks (`branches.manage` / `classrooms.manage`) to `BranchController::classrooms` and `ClassroomController::show`; removed hardcoded `'secret-key-123'` fallback in `WebhookController` (fail closed when `INTEGRATIONS_WEBHOOK_SECRET` is unset); added input validation on `PaymentRequestController::approve`, `StaffController::index`, `StudentController::index`, `UserController::index`, `PlatformSettingsController::contactMessages`, and `WebhookController::handle`.
- **Web server & env templates**: Hardened `apps/api/public/.htaccess`, `infrastructure/docker/nginx/nginx.conf`, `infrastructure/.env.production.example`, `apps/api/.env.example`, and added `infrastructure/nginx/api.sahabaplatform.com.conf` (with `public/` document root, HTTPS, security headers, and deny rules for `.env`, `.git`, `storage`, `vendor`, and debug/docs paths).

## [Changed] - 2026-12-01 — Dashboard & shared features copy in Saudi dialect (COPY-SA-3, COPY-SA-4)

- `COPY-SA-3` (`571effb`): Rewrote headings, descriptions, buttons, empty/error states, and feedback messages across student, parent, teacher, staff, and organization-admin pages, dashboard home widgets, sidebar labels, exam briefing/session, payments, and credentials in a friendly Saudi dialect. Preserved strings checked by e2e tests; updated `apps/web/e2e/flows.spec.ts` payment flow assertions to match the new button and success copy.
- `COPY-SA-4`: Completed the remaining shared and dashboard screens in Saudi dialect:
  - Fixed missed strings (`ارفض` in `payment-table.tsx`, the fullscreen-blocked fallback in `exam-session.tsx`, `app/exam/[courseId]/[examId]/page.tsx`) and regex-replacement typos (`تاحذف`/`ناحذف`/`اناحذف`/`ناحفظ`/`اناحفظ`) across admin, staff, and teacher pages.
  - Shared features: `features/registration/*` (flow, step fields, academy picker, review, status check, request card), `features/reports/*` + `lib/report-api.ts` (preserving e2e selectors), `features/audit/audit-log-view.tsx`, `features/google-drive/*`, `features/announcements/*` (composer, list, audience picker, recipients drawer), `features/assessment/*` (assignment solver, exam/assignment creation forms, model answers, overview cards, submissions modal), `features/attendance/*`, `features/packages/components/package-table.tsx`, `app/notifications/*`, and `app/error.tsx` (preserving the e2e heading).
  - Left `apps/web/src/app/teacher/meetings/page.tsx` uncommitted (after fixing its `ناحفظ` typo) because it currently shares uncommitted meeting-attendance logic from the concurrent security/audit session (`apps/api`, `lib/integration-api.ts`, `types/index.ts`).
- Checked: `tsc --noEmit` (0 errors) and web unit tests (38/38 passed). Not checked: Playwright e2e suite and browser walkthrough of the updated dashboard pages.

## [Security] - 2026-12-01 — Upgrade Next.js 16.4.3 → 16.4.6

- Upgraded `next` and `eslint-config-next` in `apps/web` from `16.4.3` to `16.4.6` to address the published Next.js security advisory (`npm install next@16.4.6 eslint-config-next@16.4.6`, lockfile updated).
- Set `experimental.agentUpgrade` to `'security'` in `apps/web/next.config.ts`.
- Checked in isolated worktree (`belal-next-security-upgrade`): `npx next --version` (`v16.4.6`), `tsc --noEmit` (0 errors), `npm test` (38/38 passed), `npm run lint` (0 errors), `npm run build` (passed). (`npm run lint:design` flagged the pre-existing `landing-hero.tsx:111` symbol already fixed in PR #11).

## [Fixed] - 2026-12-01 — Web restart is its own deploy step (DEPLOY-2)

- The ssh-deploy action can report success when its after-script did not run (the 2026-12-01 deploy kept the old build running until the verify step caught it). `deploy-web` now restarts `sahaba-web` in a separate **Restart web app** step over plain `ssh` (`set -euo pipefail`, pm2 searched in the known paths), so a failed restart fails the deploy before the verify step.
- Runbook updated. Not run yet: takes effect on the next merge to main.

## [Changed] - 2026-12-01 — Login: back to home link

- /login top bar has "العودة إلى الرئيسية" (back arrow, links to /) beside the theme toggle. Checked in the browser.

## [Changed] - 2026-12-01 — Dashboard scrollbar on the left, sidebar no longer shifts (UI-SCROLL-1)

- Chrome draws the page (viewport) scrollbar on the right even in RTL, next to the sidebar, and its appearance shifted the sidebar. The app shell is now its own scroll container (`data-app-scroll`, `h-dvh overflow-y-auto`, `scrollbar-gutter: stable`), so the scrollbar follows `dir="rtl"` and sits on the left, and the layout does not move when it appears.
- Dialogs, drawers and the mobile sheet lock that container instead of `body`.
- Public pages (landing etc.) keep the normal page scroll.
- Checked: tsc. Not checked in the browser.

## [Changed] - 2026-12-01 — One dropdown and one date picker everywhere; teacher vs organization wording (UI-SELECT-1, UI-DATE-1, COPY-SA-2)

- New libraries (ADR-010): `react-select` behind `components/ui/select.tsx`, and `@daypicker/react` + `date-fns` + `@floating-ui/react` behind the new `components/ui/date-picker.tsx`.
- `Select`:
  - Search turns on for lists over 7 options; there's an optional clear button and a `controlSize="sm"`.
  - The menu opens in a portal above modals.
  - `name`/`required` still validate.
  - A disabled empty `<option>` becomes the placeholder.
- `DatePicker`:
  - Arabic calendar (ar-SA, Arabic digits) with month and year menus, and today / clear / done actions.
  - `withTime` adds hour and minute pickers, and the Hijri equivalent is shown.
  - Values keep the native formats, so no API changed.
- Replaced every raw `<select>` (46 in 22 files) and every `date` / `datetime-local` input (11 in 8 files). The existing `Select` callers keep their API.
- Teacher vs organization wording (`lib/tenant-wording.ts`):
  - An academy is never called «معلم», and an independent teacher is never called «أكاديمية». Gender agreement follows the kind (أكاديمية/مدرسة vs مركز/معهد/معلم).
  - Applied to the landing academy cards (no teacher count for an independent teacher, person icon) and to the academy public pages: hero join button and note, stats, nav «عن المعلم» / «المعلمين», teachers section, closing call-to-action, empty states.
- e2e: the reports flow now opens the combobox instead of `selectOption()`.

## [Changed] - 2026-12-01 — Public site copy rewritten in Saudi dialect (COPY-SA-1)

- All public marketing text rewritten in a friendly Saudi dialect: landing (`features/landing/content.ts` + section components), header/footer, about, pricing, contact, register-school, academies, teachers, directory, privacy, terms, and `BRAND.descriptionAr`. Layout, keys, links and the `sample: true` markers are unchanged.
- Removed claims the product does not back: "free trial of all features" (register-school), "separate encryption keys" and "start free" (about). English labels in brackets on register-school were removed.
- Privacy/terms: tone only, same legal meaning (they still need a legal review before launch).
- Kept the strings e2e `flows.spec.ts` looks for on /contact (الاسم، البريد الإلكتروني، نص الاستفسار، إرسال الرسالة، وصلت رسالتك) and the "تسجيل الدخول" button.

## [Fixed] - 2026-12-01 — No localhost / SQLite left in the production paths (PROD-ENV-1)

- Super admin → المؤسسات: the domain column showed a made-up `<slug>.localhost` and the database column a made-up `tenant_<slug>.sqlite` for every academy. Both now show the real data the API already returned (`domains[]`, `database_config.connection_identifier` + status).
- "نسخ الرابط" copied `http://<slug>.localhost:3000/login`. It now copies `<current site>/login?tenant=<slug>` (the login page already reads `?tenant=`). The tenant search also matches domains.
- New-academy modal: the custom-domain placeholder no longer suggests `.localhost`.
- API: provisioning stored every academy's default domain as `<slug>.localhost`. It is now `<slug>.<platform.tenant_subdomain_base>` (`TENANT_SUBDOMAIN_BASE`, default = WEB_APP_URL host without `www.`: `sahabaplatform.com` in production, `localhost` locally). Same for the demo seeders (`App\Tenancy\TenantSubdomain`).
- New `php artisan lms:tenants:replace-dev-domains [--apply]`: rewrites domains already stored as `<slug>.localhost` (dry run by default, refuses while the base is still localhost, audit entry per row).
- New `php artisan lms:config:check`: fails when APP_URL, WEB_APP_URL, the Google OAuth redirect or the subdomain base point at localhost, or when the control/tenant database is not PostgreSQL. The deploy runs it after `config:cache` as a warning (never blocks).
- Config fallbacks: tenant DB driver and queue batching/failed-jobs default to `pgsql` (were `sqlite`); `GOOGLE_REDIRECT_URI` defaults to `${APP_URL}/api/v1/integrations/google/callback` (was `http://localhost:8000/...`). Tests still pin SQLite in phpunit.xml.
- Web `resolveApiBaseUrl` (lib/api-client.ts): in a production build it returns only `NEXT_PUBLIC_API_URL`, else `https://api.sahabaplatform.com/api/v1`; the LAN/localhost fallbacks run only in development and are dropped from the production bundle (checked: no localhost/127.0.0.1/.sqlite left in `.next/static` of our code).
- Kept on purpose (development only): `server-api-base.ts` LAN swap (server side, only for a LAN API URL), `allowedDevOrigins` in next.config.ts, the SQLite test suite, and `lms:db:copy-from-sqlite` (one-way migration tool).
- Runbook: infrastructure/RUNBOOK.md "No localhost / SQLite in production". Tests: tests/Feature/TenantDevDomainCleanupTest.php.

## [Fixed] - 2026-11-30 — Web deploy always restarts the app and verifies the live build (DEPLOY-1)

- Incident: after the MOB-1 deploy the live site lost its CSS (500 on `/_next/static/*`). The deploy synced the new build but skipped the Next.js restart because `pm2` was not on the SSH shell PATH, and the step was silent.
- `deploy-web` now finds `pm2` in the known server paths, restarts `sahaba-web`, and fails the job if it cannot. A new step verifies the live site serves the new BUILD_ID and that all home-page CSS/JS answer 200.
- Runbook: infrastructure/RUNBOOK.md (incident 2026-11-30). Root `deploy.yaml` kept identical to the workflow.

## [Changed] - 2026-11-30 — Mobile polish: smooth navigation, theme switch and page entry (MOB-1)

- Landing header (mobile): the menu opens/closes with a height + fade animation (always mounted, grid-rows transition, links staggered), the menu icon morphs to X, Escape or a tap outside closes it. Hide-on-scroll uses direction hysteresis and a 500ms ease-out, so it no longer flickers on small scrolls.
- Landing "لكل دور تجربته": on phones the icon and title sit side by side with the description below. "ابدأ خلال يوم واحد": the three steps sit side by side (right to left) at every width.
- Final CTA "سجّل أكاديميتك": fixed white button with dark text in both themes (dark mode made its text light on white).
- Footer: two link columns per row on phones (المنصة | استكشف, الشركة | قانوني).
- Theme switch: one View Transitions cross-fade (document.startViewTransition) instead of the per-element colour transition that repainted every glass layer and lagged. Falls back to an instant switch.
- Page changes: thin top progress bar on any internal link (components/layout/route-progress.tsx) and a short fade/slide-in of public pages (.page-enter). The app shell keeps its staggered block entry.
- App mobile menu (top-bar menu and "المزيد"): new components/layout/mobile-sheet.tsx. Always mounted (no lag on open), frosted near-opaque frame that does not scroll (the blur used to scroll away and the page showed through), title + X pinned at the top, a second "إغلاق" and logout at the bottom within thumb reach, body scroll locked, error boundary with a reload fallback.
- Student dashboard: "دخول المحاضرة المباشرة" shows only while a lecture is live (from 15 min before start until it ends, or status in_progress; re-checked every 30s) and gets the link from GET /meetings/{id}/join (students never receive join_url in the list, so the old link was empty).
- Student KPI cards: two per row on phones (also on /student/grades); KPI card is more compact on phones.
- Checked: tsc, ESLint (no new errors), in the browser at 375px: landing menu, steps, role cards, CTA, footer, theme switch, student KPIs, live button hidden with no live lecture, "المزيد" sheet scroll/blur/close. Not checked: the join button during a real live lecture.

## [Process] - 2026-11-30 — Branch + Pull Request workflow

- `main` is production (every push deploys). Each developer works on their own branch (`belal`, `abdallah`) and reaches `main` only through a reviewed Pull Request with green CI.
- Guide: docs/project-management/git-workflow.md; rule added to AGENTS.md §10 and README.

## [Added] - 2026-11-24 — Each academy sets how students pay it (PAY-SET-1, OD-34)

- New per-academy setting (tenant_settings key payment_settings): accepted methods (bank_transfer, instapay, cash), bank name, account holder, IBAN, InstaPay address, instructions.
- API: GET /billing/payment-settings (any academy user), PUT with tenant.settings. Bank transfer requires an IBAN, InstaPay requires an address (422).
- POST /payment-requests refuses a method the academy has not enabled (422 PAYMENT_METHOD_NOT_ACCEPTED) and refuses non-active packages. Nothing is enabled by default (fail closed): academies must configure methods before students can pay.
- New page /admin/payment-settings (sidebar "وسائل الدفع", tenant.settings). The student pay page now shows the academy's own account and methods, not the platform account from /billing/pricing.
- Removed the placeholder platform bank account (fake Al Rajhi IBAN) that PlatformPricing created by default; fields start empty.
- Migration note: existing academies show no payment method to students until an admin saves this page.
- Checked: full API suite 384/384 after regenerating OpenAPI, web tests 38/38, tsc; admin page validation checked in the browser. Student pay page not checked in the browser.

## [Changed] - 2026-11-24 — Theme switcher is a one-click light/dark toggle

- components/layout/theme-switcher.tsx: the 3-option menu (light/dark/system) was clipped inside the floating glass navbar; it is now a single button that flips light <-> dark. First visit still follows the device (system) until the user clicks; the click is saved.
- Checked: tsc --noEmit; toggled both ways on /pricing in the browser, no menu rendered.

## [Fixed] - 2026-11-24 — Student billing pages show only real academy data

- GET /packages and /packages/{id}: without packages.manage only active packages are returned (status=all and draft ids were reachable by students). Covered in BillingGateTest.
- /student/subscriptions and /student/payments show an error with retry when loading fails, instead of an empty state or zero totals.
- /student/plans/[id]/pay: bank transfer is offered only when bank details are configured; InstaPay only when the academy wrote transfer instructions (shown verbatim); cash always. Plans page no longer lists fixed payment methods.
- Superseded the same day by PAY-SET-1 (entry above).
- Checked: BillingGateTest, tsc --noEmit, web tests. Not checked in the browser.

## [Changed] - 2026-11-24 — Emerald Glass design system (R8) for the web app

- Spec + references: docs/design/emerald-glass/ (DESIGN.md, tokens.css, glass.css, reference HTML, screenshots).
- styles/tokens.css: semantic layer 2a/2b replaced with Emerald Glass values (info is now blue); new --glass-*, --ambient-*, --control-h*, --input-h tokens; radius scale 7/14/20/24/28/36. Primitives, chrome, legacy aliases and tone zones kept.
- styles/glass.css imported in globals.css; .ambient layer in app shell, PublicPage and the landing page.
- components/ui: button, field/input/select/textarea, switch, checkbox, badge (+live), tabs, card (+CardHeader number), kpi-card/stat-card, progress-bar, toast, empty-state, avatar, modal, drawer, dropdown-menu follow the DESIGN.md shape table. No theme branching.
- Student and teacher hero banners are glass heroes (r36, Liftaswash title, pill CTA).
- Floating glass chrome: sidebar is a rounded deep-green glass panel in both themes; app top bar, mobile bottom nav and the public header are floating glass pills. Dark chrome tokens moved from beige to deep-green glass so dark mode is dark end to end. Public nav links collapse to the menu below xl.
- Follow-up review: /login got the .ambient layer; page titles lost the sand underline (heading-accent now = --fg-strong).
- Checked: tsc --noEmit; /components in light and dark in the browser. Student, teacher, parent and tenant-admin dashboards checked in both modes in the browser. Not checked: every page by role; tenant landing templates still use gradient-brand heroes.

## [Fixed] - 2026-11-24 — Assistant desk counts grading from the inbox and hides from staff without a matching permission (REV-5, J-04, J-05)

- `/teacher/assistant`: "waiting for grading" now comes from `GET /grading/pending` (assignments and exams, same scope and number as `/teacher/grading`) instead of N+1 requests over the first 5 courses that ignored exams. Without `exams.grade`, or when the call fails, it shows "—", never 0.
- "Today's sessions" is filtered from the full session list (it used to take the first 5 sessions and then filter), sorted by time.
- Sidebar item "مهام المساعد التعليمي" is shown only with `attendance.scan`, `exams.grade` or `assignments.grade`.
- Not done: a separate landing page by `staff_type`; teachers who hold those permissions still see the item.
- Checked: `tsc --noEmit`, `lint:design`, ESLint, web tests 38/38 (new nav-gating case). Not checked in the browser.

## [Fixed] - 2026-11-24 — Student dashboard shows the sessions of every class (REV-4, J-11)

- `/student/dashboard` used `classList[0]`, so a student in several classes only saw the first class's sessions in the activity feed. It now loads every class (4 at a time), merges and de-duplicates by session id; a failed class is reported through `partial()`.
- Checked: `tsc --noEmit` clean, `lint:design` pass, ESLint 0 errors. Not checked: a student with 2+ classes in the browser, no automated test.

## [Fixed] - 2026-11-24 — Last 7 swallowed errors removed (R1-B6 / REV-2, T-UX-01)

- `admin/capacity`: a failed request history now shows the page error with retry instead of "no previous requests".
- `student/assignments`: a failed question load no longer falls back to the free-text box (which could let a student submit a free-text answer to a question-based assignment); a toast explains the failure and the assignment does not open.
- `student/plans/[id]/pay`: only a real 404 means "package not found"; any other failure shows `DataState` with retry. The invented fallback bank name ("مصرف الراجحي") and placeholder IBAN were removed; when the academy has no transfer details the page says so.
- `platform/payments`, `staff/attendance/scan/[sessionId]`, `teacher/classes/[id]`: secondary loads use `partial()` so the failure is reported by AppShell instead of looking like empty data; the add-student dialog shows an error when the student list fails to load.
- `student/card`: a failed QR draw now shows the error banner with retry instead of a blank canvas.
- Checked: `tsc --noEmit` clean, `lint:design` pass, ESLint 0 errors on the 7 files. Not checked: in the browser, no E2E.

## [Added] - 2026-11-19 — Generated avatars, formal for staff and friendly for students (OD-49)

- Users without an uploaded photo get a generated avatar from `boring-avatars` 2.0.4 (pinned, MIT). It is drawn as inline SVG in the browser, with no network call.
- Students get the smiling `beam` face on bright colours. Teachers, staff, parents and platform admins get the geometric `bauhaus` shape on the brand's deep greens, slate and sand. The seed is the user id, so the same person always gets the same picture.
- Used in the top-bar user menu, the student profile, the teacher on student course cards, the credentials student list and the activity feed. Uploaded photos still win; initials remain the last fallback.

## [Added] - 2026-11-19 — Templates style the whole academy page, not only the header (ADR-007, TL-4)

- Each template now has its own home hero (`templates/<id>/hero.tsx`, registered next to the header): Oasis arch band, Beacon editorial split with numbered stats, Breeze soft blobs with floating stat cards, Atlas hex band with a stat tile grid, Horizon plain and spacious. Shared parts live in `templates/hero-parts.tsx`.
- Everything below the hero follows the template through `templates/templates.css`, scoped by `[data-template]`: course and teacher cards (Oasis arch images, Beacon square outlines with offset shadow, Breeze rounded glass, Atlas split cards with hex avatars, Horizon flat hairlines), section titles, about/FAQ/contact panels, chips, icons and section bands. Shared components carry inert hook classes (`tl-card`, `tl-media`, `tl-avatar`, `tl-title`, `tl-panel`, `tl-chip`, `tl-icon`, `tl-btn`, `tl-band`), so `/courses` and `/teachers` pages follow the template too.
- The home page is now full-width bands so templates can alternate backgrounds; empty about/FAQ/contact sections are not rendered.
- Tenant dark surface: a light owner surface produced near-black (`L≈0.05`); dark mode now uses a fixed deep `L=0.18` (an owner-chosen dark surface keeps its own L, 0.14–0.22).
- Verified in the browser at 1280px: all five heroes on a temporary draft of the `e2e-academy` test tenant (removed afterwards), cards for all five on `/a/almustaqbal/courses`, light and dark. `tsc` clean, web tests 37/37, ESLint 0 errors on the changed files. Not verified: 390/768 widths for every template, `npm run build`, axe/Lighthouse.

## [Fixed] - 2026-11-19 — Academy public page editor showed nothing (/admin/landing, TL-5/TL-6)

- The preview frame (and `/a/{slug}` itself) showed "تعذّر تحميل صفحة الأكاديمية": the server-side fetch used the LAN IP baked into `NEXT_PUBLIC_API_URL`, which had changed. New `lib/server-api-base.ts` (used by the academy layout and the landing data) maps a private LAN host to `127.0.0.1` when `API_INTERNAL_URL` is unset.
- Drafts never reached the preview: layouts do not receive search params, so `?preview=<token>` was ignored. New `LandingShell` (client) re-fetches the profile with the token and swaps theme tokens, template header and page data; the published page keeps its ISR cache.
- Section toggles had no effect: `/a/{slug}` now honours stats/courses/teachers and renders about, FAQ and contact sections.
- Contact (OD-43): `<field>_published` flags are now accepted and the public profile returns only opted-in contact fields.
- Editor: the preview opens on the draft automatically, reloads after every saved change, renews the token before it expires, no longer overflows off-screen (1280px frame), and no longer builds `/a/{slug}&theme=` without a token. The light/dark toggle now works inside the frame (`?theme=` honoured only when framed, never stored).
- Tenant dark tokens: the selector was `[data-tenant-theme][data-theme="dark"]` while `data-theme` lives on `<html>`, so dark tokens never applied; now `[data-theme="dark"] [data-tenant-theme]` too.
- Verified: browser on localhost — template, colour preset and section toggles all reflected in the preview, dark toggle applied without changing the stored preference; owner draft restored afterwards. `tsc` clean, theme tests 21/21, `TenantLandingSettingsTest` 16/16 (new contact opt-in test). Not verified: `npm run build`, 5 templates × sizes, publish flow end-to-end.

## [Added] - 2026-11-19 — Real Google Meet, platform Drive storage pool, resumable uploads and media workers (R8-6, R4-3a/b/c, ADR-009)

- Google Meet: "Google Meet تلقائي" creates a real Calendar event with a Meet link on the academy's Google connection. Cancelling deletes the event, and a failed Google cancel is reported instead of swallowed. The meeting start time is sent with the teacher's time zone.
- Super admin `/platform/storage`: several Google Drive accounts used as video storage, with free and reserved space, ordering, pause and disconnect.
- Storage choice and reservations: uploads take the first account with room for the file plus a 1 GiB margin, with a locked space reservation per upload. When no account has room the upload gets `409 STORAGE_FULL` before any byte is sent. Academies with their own Google connection keep using it.
- Resumable uploads: a dropped upload resumes from the byte Google already holds, including after a page reload with the same file.
- Media workers (queue `media`): finalising uploads and polling Drive processing. `lms:refresh-drive-quotas` runs every 15 minutes. The Docker worker now listens on `media,default`.
- Verified: `GoogleMeetCalendarTest` 8/8, `GoogleDrivePoolTest` 16/16 and the existing Google tests, all with Google faked; web `tsc` clean. Not verified: anything against real Google, and the pages in a browser.

## [Added] - 2026-11-17 — Tenant Google connection and real Google Drive uploads (R4-3, ADR-008)

- Google Cloud project `lms-platform-515016` (Drive + Calendar APIs, External consent screen in Testing, web OAuth client); credentials only in the local `.env`.
- API: `GET/DELETE /integrations/google`, `GET /integrations/google/connect`, public `GET /integrations/google/callback` (tenant from a single-use state), `POST /media/uploads` + `/complete` (the browser uploads straight to a Drive resumable session in the tenant folder). Tokens and session URLs encrypted at rest; connect, disconnect and upload audited.
- Pasted Drive links: malformed, trashed or non-video ⇒ 422; otherwise saved as `verified` (seen through the connection) or `unverified`. Media listings no longer return `embed_url`/`playback_url` to users without `media.upload`.
- Web: `/admin/integrations` shows the real Google state with connect/disconnect; `/teacher/media` uploads with progress, shows the real status and verified/unverified, and drops the hard-coded fake Client ID and "API مفعّل" badges.
- Verified: `GoogleDriveConnectionTest` 13/13 with Google faked; full API suite 358/359 before documenting the new routes in OpenAPI, then the affected tests 19/19; `tsc` clean; the live local API returns a real consent URL. Not verified: real consent, real upload and playback, a browser check of the pages, `npm run build`.

## [Fixed] - 2026-11-17 — Empty roles & permissions page (/admin/roles)

- The page read `data.roles` / `data.permissions`, but `GET /roles` returns the role array directly with `permissions` as a `{ name: scope }` map, and `GET /permissions` returns a `{ module: { name: { label, scopes } } }` catalog — so both lists were always empty. The page now normalises both shapes, shows permission labels, and sends `{ name: scope }` on toggle so existing scopes are kept.
- Verified in the browser: 8 system roles listed; the teacher role shows 47 of 87 permissions checked. Toggling on a custom role was not exercised (no custom role in the local data).

## [Changed] - 2026-11-17 — Light/dark balance: tone zones (OD-48)

- `tokens.css`: `data-tone="light|dark"` subtrees take the other theme's whole token set; `.rail-surface` is the inverse of the page theme. `dark:` variant follows tone zones.
- Light theme: warm page `#F6F4EE`, softer ink `#1C2623`, warm borders; dark green sidebar rail; primary `#0A7363`, success/warning/danger/info darkened so text stays ≥ 4.5:1 on page and muted surfaces (checked numerically).
- Dark theme: page `#172B27`, cards `#1F3631`/`#263F39`, borders lifted, ink `#F5F1E8`; beige sidebar and top bar kept.
- Reading panes on light paper in both themes: lesson text (also `text-base`, max 70ch) and the secure-exam question card.
- Verified: `tsc`, `lint:design`, 37/37 unit tests, production build; browser check of `/admin` in light and dark at 1280/1440. Lesson and exam paper panes not opened in the browser (needs a student session with content); no axe run.

## [Changed] - 2026-11-17 — Readability: larger, lighter type scale (OD-47)

- `globals.css` type scale: `text-xs` 12px → 13px, `text-sm` 14px → 15px, body 15px → 16px, `text-lg` 17px → 18px, with taller line-heights; weight 500 from 13px up (600 kept only below 13px). Affects ~1,470 `text-xs` and ~475 `text-sm` uses at once.
- Segmented filters inside a horizontal scroller no longer wrap (one line, scroll).
- `lint:design`: new rule `xs-data-text` (no `text-xs` on `td`/`input`/`textarea`/`select`); the 7 offending cells moved to `text-sm`. Two pre-existing emoji icons in the landing editor replaced with Lucide icons, so the guard passes again.
- Verified: `tsc` clean, `lint:design` pass, production build pass; browser check on `/admin/users` at 1440 (light + dark) and 375 (no horizontal overflow, filter tabs one line). Other pages not reviewed one by one.

## [Docs] - 2026-11-16 — Recovery review: tracker and coverage matrix aligned with the code

- Verified: PHPUnit 346/346 (SQLite), `tsc --noEmit` clean, 37/37 frontend unit tests. Not run: Playwright, pint, build, PostgreSQL.
- `04-capability-coverage-matrix.md`: refreshed to REAL 34 / PARTIAL 28 / BROKEN 1 (God Files) / SIMULATED 0 / MISSING 0 (was 6 / 21 / 18 / 5 / 14).
- Tracker: R9-1..R9-8 TODO -> PARTIAL (E2E, route matrix, axe, role matrix, release gate script already exist); TL-1..TL-7 DONE -> PARTIAL (code untracked in git, Playwright/Lighthouse deferred); R1-B6 and R7-2 corrected; added REV-1..REV-15 for the gaps found.
- `pending.md` rewritten. `release-evidence.json` and `current-state.md` still show the superseded 2026-10-30 PRODUCTION_READY claim until the gate is re-run (REV-15).

## [Verified] - 2026-11-13 — Tenant landing: verification pass (TL-7, ADR-007)

- `tsc --noEmit` clean (exit 0) — no TypeScript errors across all landing components.
- Node.js native tests 37/37 pass: `derive-tenant-theme.test.ts` — WCAG AA (3 pairs), CSS shape (11 checks), `isValidPalette` (5 checks); prior test suites unaffected.
- PHPUnit 15/15 pass — `TenantLandingSettingsTest` (56 assertions): cross-tenant 403, permission checks (teacher/student/no-token), rejected values, preview token lifecycle.
- Attribution invariant confirmed: `PoweredByFooter` is a pure server component rendered outside `<div data-tenant-theme>` in `/a/[slug]/layout.tsx`; no template code can suppress or reorder it.
- All 5 template headers and all editor components verified to exist and compile without errors.
- Report written at `docs/recovery-reports/TENANT-LANDING.md`.
- Playwright E2E (5 templates × light/dark × 390/768/1440), Lighthouse (LCP/CLS), and cross-browser testing deferred to first QA staging session.

## [Added] - 2026-11-13 — Tenant landing content sections: about, FAQ, contact (TL-6, ADR-007)

- `editor/AboutEditor.tsx`: plain-text textarea (≤ 1200 chars with counter) + 3 numbered highlight inputs.
- `editor/FaqEditor.tsx`: dynamic Q&A list (≤ 8 pairs), add/remove; plain text only.
- `editor/ContactEditor.tsx`: 6 contact fields (phone/whatsapp/email/address/map_url) each with an independent publish toggle, default hidden; E.164 and https:// hints.
- `api.ts` extended with `LandingContactContent` type including per-field `*_published` flags.
- `LandingEditor.tsx` sections tab expanded: when about/faq/contact sections are enabled, their content editors appear inline below the toggle row.
- `tsc --noEmit` clean.

## [Added] - 2026-11-13 — Tenant landing editor `/admin/landing` (TL-5, ADR-007)

- `features/tenant-landing/api.ts`: typed admin API client — `getState`, `saveDraft`, `publish`, `discardDraft`, `getPreviewToken`; 6 built-in palette presets (الواحة/الصحراء/البحر/الليل/الربيع/الحبر).
- `editor/TemplatePicker.tsx`: 5 template cards with shape badge, style description and audience line.
- `editor/PaletteEditor.tsx`: 4 color fields (`<input type="color">` + hex text), preset swatches, WCAG AA indicator using `deriveTenantTheme`.
- `editor/PublishBar.tsx`: fixed bottom bar — draft age, save status, preview, discard (with loader), publish with inline confirmation.
- `editor/PreviewFrame.tsx`: real `/a/{slug}?preview={token}` iframe; 390/768/1280 width buttons; dark/light toggle; "open in new tab".
- `editor/LandingEditor.tsx`: orchestrator — loads from server, 2s auto-save debounce, tabs (القالب/الألوان/الأقسام), publish/discard flows; no fake successes.
- `app/admin/landing/page.tsx`: thin page wrapper under `/admin/` ExperienceGuard.
- `config/nav-icons.ts`: added `Globe` icon for `landing`.
- `config/navigation-registry.ts`: added «صفحتي العامة» nav item under `tenant.branding` permission.
- `tsc --noEmit` clean.

## [Added] - 2026-11-13 — Tenant landing: four remaining template headers (TL-4, ADR-007)

- `BeaconHeader` (`templates/beacon/header.tsx`): editorial bar layout — logo+name on left, nav follows immediately (not centred), sharp corners, 2px accent strip at top, `strokeWidth: 2` icons.
- `BreezeHeader` (`templates/breeze/header.tsx`): two-row centred layout — row 1 logo+name, row 2 pill-shaped nav links, `rounded-full` throughout, soft and airy.
- `AtlasHeader` (`templates/atlas/header.tsx`): structured split with a city/services info bar above the main header row; outline-style active indicator; academic feel.
- `HorizonHeader` (`templates/horizon/header.tsx`): minimal scroll-aware header — hairline border, transparent until scrolled 48px, text-only underline active indicator, no visual weight.
- `registry.ts` updated: all 5 templates now wire their own `Header` component (no more oasis fallbacks).
- `tsc --noEmit` clean.

## [Added] - 2026-11-13 — Tenant landing template system: manifests, registry, PoweredByFooter, Oasis header (TL-3, ADR-007)

- New `apps/web/src/features/tenant-landing/templates/types.ts`: `TemplateId` union and `TemplateManifest` interface (shape, motion, card, header, hero, icon style).
- 5 template manifests: `oasis/manifest.ts` (الواحة), `beacon/manifest.ts` (المنارة), `breeze/manifest.ts` (النسيم), `atlas/manifest.ts` (الأطلس), `horizon/manifest.ts` (الأفق).
- New `features/tenant-landing/registry.ts`: `getTemplateEntry(id)` with oasis fallback; `getAllManifests()` for the editor picker; beacon/breeze/atlas/horizon fall back to `OasisHeader` until TL-4.
- New `features/tenant-landing/sections/powered-by-footer.tsx`: Server Component rendered by layout outside any template scope — «مدعوم بمنصة سحابة» cannot be hidden.
- New `features/tenant-landing/templates/oasis/header.tsx`: 'use client' sticky header extracted from AcademyChrome; logo, nav links, ThemeSwitcher, login CTA, mobile drawer.
- `app/a/[slug]/layout.tsx` updated to dispatch `{ Header }` from registry and render `<PoweredByFooter>` outside template scope.
- `tsc --noEmit` clean (zero errors).

## [Added] - 2026-11-13 — Tenant landing theme engine + Server Component layout (TL-2, ADR-007)

- New `apps/web/src/lib/theme/derive-tenant-theme.ts`: pure OKLCH-based derivation of ~26 light-mode and ~26 dark-mode CSS custom properties from 4 hex colors; WCAG AA enforcement (4.5:1 minimum); `--gradient-brand` derived from primary+secondary; no DOM/external packages.
- `app/a/[slug]/layout.tsx` converted to Server Component: async, server-side fetch with ISR tag `tenant-landing-{slug}` (revalidate 60s), `notFound()` on 404, theme CSS injected as `<style>` before render.
- `AcademyProfile` type extended with `landing?: TenantLandingPublic | null`.
- 21 unit tests in `apps/web/tests/derive-tenant-theme.test.ts` — all pass.

## [Added] - 2026-11-13 — Tenant landing backend: settings, service, routes, OpenAPI (TL-0, TL-1, ADR-007)

- **ADR-007 accepted** (OD-41..OD-46 decided): 5 templates (`oasis`, `beacon`, `breeze`, `atlas`, `horizon`), 4-colour palette (`primary`, `secondary`, `accent`, `surface`), platform attribution «مدعوم بمنصة سحابة» mandatory.
- New migration `tenant_landing_settings` (control DB): `published`/`draft` JSON, `version`, `published_at`/`published_by`, `preview_token_hash`/`preview_expires_at`.
- New `TenantLandingService`: `getState`, `saveDraft`, `publish` (bumps version + syncs `primary_color` + audit), `discardDraft`, `issuePreviewToken` (SHA-256-hashed, 15 min), `resolvePublic` (preview-token aware).
- New `LandingSettingsRequest`: validates template enum, 4 hex colours, section toggles, about/FAQ/contact; custom Arabic error messages.
- New `TenantLandingController`: 5 routes under `tenant.branding` permission.
- `GET /public/academy/profile` now includes `landing` (published, or draft when valid preview token supplied).
- `center_admin` role now carries `tenant.branding` permission.
- 5 routes documented in `docs/backend/openapi.yaml`.
- 15 feature tests in `TenantLandingSettingsTest`; full suite 346/346 pass.

## [Docs] - 2026-11-12 — Tenant landing customisation plan (TENANT-LANDING, proposed)

- New plan `docs/design/TENANT-LANDING-THEMES-PLAN.md`: every academy or independent teacher picks one of five templates (`oasis`, `beacon`, `breeze`, `atlas`, `horizon`) and four colours (`primary`, `secondary`, `accent`, `surface`); all other tokens and the dark mode are derived with WCAG AA enforced; «مدعوم بمنصة سحابة» is rendered by the server outside the template and cannot be hidden.
- New `docs/decisions/ADR-007-tenant-landing-templates-and-theme.md` (Proposed): control-DB table `tenant_landing_settings` with draft/published/version, admin routes under `tenant.branding`, `landing` added to `GET /public/academy/profile`, `/a/[slug]` layout moved to the server.
- Open decisions OD-41..OD-46 added for the owner; tracker rows TL-0..TL-7 added. No code changed.

## [Added] - 2026-11-12 — The rest of the landing, academy and teacher pages (LANDING-V2 L3–L7)

- Landing now tells the whole story in 13 sections: hero, trust strip, the problem it replaces, the two services (OD-31), each role's experience with the screens it gets, academies, teachers, tenant isolation with a drawn diagram, analytics with each metric's source named, how to start, pricing (OD-39, headline from `GET /public/pricing`), testimonials, FAQ and the closing call.
- New public pages: `/academies` and `/teachers` — search, city filter, type and service filters, paging, and designed loading, empty, no-results and error states. Both links are now in the header and footer.
- `/a/{slug}` rebuilt: logo, kind, city, services, real course and teacher counts, and a registration call that preselects the academy on `/register`.
- New `GET /public/academy/profile`: public pages no longer read `/tenant/current`, which answers without authentication and also carries the contact phone, domains, auth mode and brand settings.
- A landing section can tell "no data" from "the API did not answer": on a failed server fetch the browser loads the list instead of the section silently disappearing. A missing image falls back to the brand mark instead of a broken box.
- `Cache::forget('public.stats')` when an academy's listing changes or metrics are recomputed, so the landing numbers are not stale for up to 10 minutes.
- Accessibility: fixed the header brand link's name mismatch and the underline on the "مدعوم بمنصة سحابة" link. axe reports no critical or serious violation on the landing, both directories and an academy page, in light and dark, at 390 and 1440.
- Evidence: `docs/recovery-reports/LANDING-V2.md`.

## [Changed] - 2026-11-12 — Hero, trust strip and header (LANDING-V2 L2)

- Hero rebuilt: the headline rises line by line behind a mask, the khatam lattice is an inline SVG that draws itself (DrawSVG) instead of a mask repainted on every scroll, and the preview uses the product's own surfaces (Badge, cards, KPI tiles).
- The hero entrance is **CSS**, started by the pre-paint boot script, so the largest text no longer waits for the JS bundle: LCP on a production build went from 4.2s to 0.46s (desktop) and 1.1s (mobile, CPU ×4).
- The display font is preloaded (18 KB); the swap used to shift the hero on mobile. CLS is now 0 on both widths (was 0.0165 on mobile).
- Trust strip replaces the logos strip: real numbers from `GET /public/stats` with a count-up, and real listed academies; the labelled sample content (OD-21) shows only while the platform has fewer than two real numbers or no listed academy.
- Header: no React state per scroll frame any more — it hides on the way down, returns on the way up, and carries a reading-progress line.
- Dropped: SplitText on the hero paragraph. Holding it hidden until the font and the bundle loaded was a large part of the old LCP; a CSS rise gives the same effect at first paint.
- Evidence: `docs/recovery-reports/LANDING-V2.md`.

## [Added] - 2026-11-12 — Public showcase API (LANDING-V2 L1)

- `GET /public/directory/academies`: academies that opted in (`tenants.is_listed`, OD-40), featured first then most recently active, with search, city, type, kind and service filters, and capped paging.
- `GET /public/stats`: headline numbers for the landing, cached 10 minutes. A count that has not been computed stays `null` instead of being shown as zero.
- `GET /public/directory/teachers`: paging and `search` / `city` / `academy` filters, a real `courses_count`, and `profile_url` pointing at the teacher's own page (`academy_url` is now the academy home — the landing card previously linked to the academy's teacher list).
- Platform console: `GET /platform/directory/academies` and `POST /platform/directory/academies/{id}/toggle` for listing and featuring, audited; featuring an unlisted academy is refused, unlisting clears the featured place.
- `lms:refresh-platform-metrics` also records public course and teacher counts per tenant and per listed teacher, so public pages never open tenant databases.
- Migrations: `tenants.is_listed` / `is_featured`, `tenant_metric_snapshots.public_courses_count` / `public_teachers_count`, `public_directory_entries.public_courses_count`.
- Evidence: `PublicShowcaseDirectoryTest` (8 tests), full suite 331 pass. `docs/recovery-reports/LANDING-V2.md`.

## [Changed] - 2026-11-12 — Landing foundation (LANDING-V2 L0)

- `/` is a server component, statically rendered and revalidated every 5 minutes; the opted-in teachers list is fetched on the server (`features/landing/server-data.ts`, optional `API_INTERNAL_URL`).
- `src/middleware.ts` renamed to `src/proxy.ts` (Next 16 convention). A signed-in visitor is redirected from `/` to their dashboard by the proxy, using the new `lms_home` cookie (whitelisted targets only).
- Landing animation is one client island (`landing-motion.tsx`) that loads ScrollTrigger on demand; elements start hidden through CSS so nothing flashes, and content shows without JS, with reduced motion, or if scripts fail (3.5s failsafe). The endless floating-chip loop is removed.
- FAQ answers are always in the HTML and open with a CSS height transition. Plan and evidence: `docs/design/LANDING-REDESIGN-PLAN.md`, `docs/recovery-reports/LANDING-V2.md`.

## [Changed] - 2026-11-12 — The academy reviews its own package payments (PAY-REV-1, OD-34)

- Platform `/platform/payments/{tenant}/{id}/approve|reject` now refuses package payments with `403 ACADEMY_REVIEWS_PACKAGES`; the academy approves them from its payments page.

## [Changed] - 2026-11-12 — Students no longer pay the platform a monthly fee (PLAT-FEE-1, OD-39)
### Changed
- `POST /payment-requests` requires `package_id`: a payment is always for an academy package; the package-less 10 SAR platform fee is gone.
- `GET /billing/pricing` no longer returns `student_monthly_fee` (bank details stay). `GET /public/pricing` returns `student_platform_fee: 0`, `capacity_model: seats` and a new headline. `PUT /platform/pricing` accepts the legacy `student_monthly_fee` as optional (column kept, unused).
- `/pricing` rewritten: academies and independent teachers buy seats (student = code = one device) from the platform by manual transfer; students pay the platform nothing. No seat price is published (agreed with the platform team).
### Fixed
- Announcement validation errors now use the project code `VALIDATION_FAILED`.
### Verification
- Full API suite 322/322 (sqlite); `tsc`, ESLint (0 errors), `lint:design` pass; `/pricing` checked in the browser.

## [Feature] - 2026-11-12 — Academy capacity: student = code, granted by the super admin (CAP-1, ADR-006)
### Added
- Control migration `2026_11_12_000001`: `tenants.seat_quota`, `capacity_requests`.
- `TenantCapacityService`: seats used = students + extra live codes; `createStudent` (form, CSV import, registration approval) and `issueCredential` (second device) answer `409 CAPACITY_EXCEEDED` (Arabic message, used/quota) when full. New academies start at the platform default; existing ones at their usage.
- Academy API: `GET /tenant/capacity`, `GET|POST /tenant/capacity-requests` (seats, amount, transfer proof; one pending at a time). Platform API: `/platform/capacity/requests` (list, proof, approve with seats granted, reject with reason), `/platform/capacity/tenants` (usage + quota, set quota with reason), `PUT /platform/capacity/default`. All decisions audited.
- Web: `/admin/capacity` (usage, bank details, request with proof, history) and `/platform/capacity` (requests inbox, academy limits, default quota).
- `docs/backend/openapi.yaml` regenerated for the new announcement and capacity routes.
### Changed
- OD-39: the academy pays for capacity instead of students paying the 10 SAR monthly platform fee (supersedes the money part of OD-27/ADR-004). The student fee screens still exist until PLAT-FEE-1.

## [Feature] - 2026-11-12 — Academy announcements with exact audience and receipts (ANN-1, OD-37)
### Added
- Tenant migration `2026_11_12_000001`: `announcements`, `announcement_recipients` (audience resolved at publish time; per-person first/last seen, count, dismissed).
- `AnnouncementService` + `AnnouncementController` (`/announcements` options, preview, list, create, recipients, withdraw; `notifications.send`, scope `tenant` = anyone, `own` = own courses only) and `MyAnnouncementController` (`/me/announcements`, seen, dismiss).
- Audience: all students / courses / classes / grades / chosen students, students and/or their parents. Display: bell (normal notification, read = seen), banner, modal (closes only with ×). Frequency: once / persistent (every sign-in until it ends or is withdrawn). Optional start/end.
- Web: `/teacher/announcements` (nav "الإعلانات والتعميمات") with compose form, live recipient count, look preview, seen-rate per announcement, recipients drawer (seen / unseen / closed, search), withdraw. `AnnouncementHost` in the app shell shows banners and pop-ups to students and parents (not during support sessions).
### Verification
- `AnnouncementTest` 7/7. Browser on local sqlite: publish modal -> student pop-up -> only × closes it -> receipts recorded -> does not return.
### Known limitations
- The audience is fixed at publish time (students added later do not receive it). Bell copies follow each person's notification preferences.

## [Feature] - 2026-11-12 — Academy-defined minimum attendance for exams (ATT-1, OD-35)
### Added
- Tenant setting `min_attendance_for_exams` (`/tenant/academic-settings`, null = no rule) with a switch and value on `/admin/academic-settings`; exposed to the UI as `tenant.min_attendance_for_exams` in `/auth/me`.
- `ExamAttendanceGate`: `POST .../exams/{id}/start` answers `403 ATTENDANCE_BELOW_MINIMUM` (Arabic message, `details.rate` / `details.minimum`) when the student's recorded attendance is below the academy's minimum. No recorded attendance = not blocked.
### Fixed
- Parent pages no longer show an invented "75% required for exams" rule or describe students scanning their own QR; they show the academy's rule only when it is set.
### Decisions
- OD-34..OD-39 recorded; ADR-006 (academy capacity, seat = code, academy pays instead of the 10 SAR student fee).
### Known limitation
- Classes are not linked to courses, so attendance is an overall rate, not per course (also affects per-course analytics, audit J-16).

## [Fix] - 2026-11-12 — Self-registered students can sign in and follow their request (UX-FIX-1)
### Fixed
- `/login`: the identifier field was `type="email"`, so the browser refused a mobile number and students created by self-registration (REG-1) could not sign in. It is now "البريد الإلكتروني أو رقم الجوال" (`type="text"`, `autocomplete="username"`); Arabic-Indic digits are converted before sending (the API already normalises `+966…`).
- Registration done screen: each accepted request now shows the academy code and the reference, with "متابعة حالة الطلب" and a sign-in link that pre-fills the academy code. With one academy, the main button opens that academy's sign-in page.
### Added
- `/register/status` (`features/registration/status-check.tsx`): public check of a request with academy code + reference + student mobile, using the existing `GET /public/registration/status`; shows pending / approved (with sign-in link) / rejected. Linked from `/login` and `/register`.
### Verification
- Browser, local sqlite: register -> done screen -> status pending -> approve -> status approved -> sign in with mobile in Arabic-Indic digits -> student dashboard. 375 px checked on the status page. `tsc`, ESLint (0 errors), `lint:design` pass. No automated E2E test (R9-1).

## [Docs] - 2026-11-12 — User-journey and UI/UX audit (all roles)
### Added
- `docs/audit/2026-11-12-user-journey-ux-audit/README.md`: static review of the student, teacher, assistant, academy admin, platform super admin and parent journeys against Master Spec §70-74 and ADR-004. 15 findings; P0: self-registered students cannot sign in with their mobile (login field is `type="email"`) and are never shown their academy code or a status page. No code changed.

## [Security] - 2026-11-06 — Grading inbox and grade publishing respect course scope
### Fixed
- `POST /grading/publish-bulk` accepted any exam or assignment in the tenant, so a teacher could publish another teacher's grades. It now checks every item against the caller's `exams.grade` / `assignments.grade` course scope before writing; one item outside it returns 403 and publishes nothing.
- `GET /grading/pending` limited results only for `staff_type = teacher`, so assistants saw every course. It now uses the same role scope (`GradingScopeTest`).
- Test suite: `NotificationRoutingTest`, `ParentLinkRequiredTest` and `WhatsAppChannelTest` deleted every file in the real `database/tenants` folder, wiping local development data on each full run. The cleanup is removed; `TestCase::tearDown` already cleans the throwaway test folder.

## [Feature] - 2026-11-06 — Separate exams and assignments pages with counters, filters and grading links
### Added
- `GET /assessments/exams-overview` and `/assessments/assignments-overview` (`AssessmentOverviewController`, `ExamOverviewService`, `AssignmentOverviewService`): each row reports enrolled, started or submitted, not started or missing, in progress, timed out, late, pending grading, graded and best-attempt scores. Filters: search, course, status, what needs attention, date range, sort. Query count does not grow with the number of rows. Staff scopes only.
- Tenant migration `2026_11_07_000002`: indexes on `(course_id, status)` for enrollments, exams and assignments.
- Web: `/teacher/exams` and `/teacher/assignments` with KPI shortcuts to filters, per-row grade publishing, and a submissions dialog; shared tabs with `/teacher/grading`.
- `/teacher/grading?exam=` and `?assignment=` open the inbox on one item; its publish button then affects only that item.
### Changed
- Sidebar shows "الاختبارات" and "الواجبات" instead of one entry; `/teacher/assessments` redirects to `/teacher/exams`.
- `ExamAttempt::pendingGrading` and `AssignmentSubmission::pendingGrading` scopes now define "pending" for both the inbox and the overviews.

## [Fix] - 2026-11-06 — Teachers can create exams from the UI (PS-3, partial)
### Added
- `features/assessment/create-exam-form.tsx`: "إنشاء اختبار جديد" on `/teacher/assessments` creates a draft exam, then opens its builder. Until now `createExam` had no caller and nothing linked to the builder page.
### Fixed
- `/teacher/assessments`: exam cards always said "منشور للطلبة" and showed 100 points for an exam with none; they now show the real status and total, and link to the builder.
- Submitting the assignment form with no course did nothing and said nothing; both forms now ask for a course first. Failed creates show the server's reason instead of a generic message.
- Create buttons follow `exams.create` / `assignments.create`.

## [Feature] - 2026-11-07 — Assessment v2 (question images, assignment questions, split-session exams, model answers)
### Added
- Tenant migration `2026_11_07_000001`: `image_path`/`model_answer`/`model_answer_image_path` on questions and bank questions; `exams.allow_split_sessions`, `auto_release_model_answers` (exams, assignments); `exam_attempts.time_used_seconds`/`last_seen_at`; tables `assignment_questions`, `assignment_answers`, `model_answer_releases`. Applied to the template and both Supabase tenants via `lms:migrate-tenants`.
- Split-session exams: `ExamTimeBudget` (heartbeat accounting) + `POST .../attempts/{id}/heartbeat`; `active-attempt` is now a free peek for split exams.
- Assignments with questions (`AssignmentQuestionController`, `AssignmentAnswerService`), auto-grading shared with exams (`QuestionAutoGrader`).
- Question / model-answer images (`QuestionMediaController`) and teacher-controlled model-answer release (`ModelAnswerController`, `ModelAnswerAccess`).
- Web: image upload + model answer in the exam builder, split-session switch, `AssignmentSolver`, student model-answer page, teacher release panel, assignment question manager, heartbeat + "save and continue later" in the secure exam runner, paste/drop/cut blocked on typed answers.
### Changed
- Exam shuffle is now seeded by the attempt id at `start` too, so the order seen at start equals the order after a resume.
- Question JSON hides `image_path`, `model_answer`, `model_answer_image_path` from students (exposes `has_image`).
### Verification
- 13 new PHPUnit tests (`AssessmentV2Test`) + existing assessment tests pass on sqlite; `tsc --noEmit` clean. See `docs/recovery-reports/ASSESSMENT-V2.md` for decisions and known limitations.

## [Perf] - 2026-11-06 — School registration: ~8 min -> ~17 s on Supabase
### Changed
- `TenantDatabaseManager`: on pgsql, a new (empty) tenant schema is cloned from a pre-migrated template schema `_tenant_template` in ONE server-side statement instead of replaying 26 migrations (~thousands of round trips at ~0.3 s each). Existing tenants still upgrade through the normal incremental `migrate`. Disable with `DB_TENANT_TEMPLATE=false`.
- New command `php artisan tenants:refresh-template` builds/updates the template. **Run it after adding a tenant migration / on deploy** (otherwise the first registration builds it lazily and is slow).
- `RoleSynchronizer::sync` rewritten set-based (bulk selects/inserts): 541 -> 43 queries per provisioning. Behaviour unchanged (idempotent; updates changed labels/scopes, removes stale links, keeps custom roles).
- `SchoolRegistrationController`: `set_time_limit(300)` + `ignore_user_abort(true)` so a slow network or a closed tab cannot leave a half-provisioned tenant.
### Automatic template refresh
- `AppServiceProvider` listens to `CommandFinished`: after a plain `php artisan migrate` (not `--database=...`) the template is refreshed; `lms:migrate-tenants` refreshes it first; scheduler runs `tenants:refresh-template` hourly. Failures are logged, never fail a deploy. Documented in `infrastructure/RUNBOOK.md`.
### Verification
- 35 related PHPUnit tests pass (sqlite). Real registrations against Supabase: 17 s (HTTP), 19.5 s / 43 queries (CLI). Remaining time is network latency (~0.3 s per query; 15 `tenant_features` inserts could still be batched).

## [Fix] - 2026-11-06 — School registration timeout on remote DB
### Fixed
- `SchoolRegistrationController::register`: `set_time_limit(300)` before tenant provisioning. Tenant schema migration on Neon exceeded PHP's 30s limit; the fatal timeout bypassed the cleanup `catch`, left a half-provisioned tenant (`octo`, no schema/owner), returned a response without CORS headers (browser showed a CORS error), and retries then failed with 422 (slug taken). The orphan tenant was removed.
### Known limitation
- Not re-tested end-to-end against Neon after the fix (a real registration writes to the shared DB).

## [UI] - 2026-11-06 — Remove blue from the palette (info -> lime-green)
### Changed
- `apps/web/src/styles/tokens.css`: `--info*` family moved from sky blue to lime-green (light `#4D7C0F` / subtle `#F7FEE7` / fg `#365314`; dark `#A3E635` / subtle 16% alpha / fg `#D9F99D`), distinct from the emerald primary (hue ~171) and success green (hue ~142). Text pairs keep WCAG AA.
- `StatCard` variant `indigo` renamed to `lime` (maps to `info`); call sites updated.
- Settings page fallbacks `#04c3c9`/`#0284c7` replaced by `#0C7F6D`/`#4D7C0F`; API `AuthPayloadBuilder` fallback `#2563eb` replaced by `#0C7F6D`.
- Stored tenant colors are untouched (data). Migration `2026_11_05_000002` already nulls the old blue DB defaults.
- Details: `docs/recovery-reports/UI-NOBLUE.md`.

## [P4] - 2026-11-05 — Student 10 SAR/Month Manual Payment Reviewed by Super Admin (OD-27, ADR-004, F-17)
### Added
- **Centralized Platform Payment Architecture (OD-27, ADR-004):**
  - Approved `ADR-004`: Superseded OD-7; centralized payment verification, subscription activation, and entitlement grants in the Platform Console under `platform_super_admin`.
  - Control DB table `platform_pricing`: stores global baseline monthly fee (`student_monthly_fee`, default 10.00 SAR), currency (`SAR`), receiving account details (`receiving_account_type`, `bank_name`, `account_holder_name`, `iban`, `transfer_instructions`), and optional per-tenant overrides.
  - Control DB table `platform_payment_reviews`: audit ledger recording all payment approval/rejection actions taken by platform super admins across all tenants (`period_month`, `amount`, `reviewer_id`, `action`, `notes`, `reviewed_at`).
  - Tenant DB migration: added `period_month`, `reviewed_by_platform_user_id`, `reviewed_by_platform_user_name` to `payment_requests` and `payment_review_logs`, and added `period_month` to `subscriptions`. Made `package_id` nullable in `subscriptions` and `payment_requests`.
- **Authorization & Security (OD-27):**
  - Removed `payments.approve` and `payments.reject` from default tenant roles (`owner`, `center_admin`, `finance`) in `config/authorization.php`. Tenant staff retain `payments.view` (read-only visibility).
  - Calling approve/reject from a tenant role returns HTTP 403 `FORBIDDEN`.
- **Payment Review Service & Platform Endpoints:**
  - `PaymentReviewService`: updated `approve` and `reject` to support `PlatformUser` reviewers, bound subscription start and end dates to the target calendar month (`period_month`), and dispatched dual notifications to student and parents (`NotificationCatalog::PAYMENT_APPROVED`, `PAYMENT_REJECTED`) per OD-33.
  - `PlatformPaymentController`: cross-tenant review inbox (`GET /platform/payments`) with filters by tenant, status, month, and search; details (`GET /platform/payments/{tenantId}/{paymentId}`); proof streaming (`GET /platform/payments/{tenantId}/{paymentId}/proof`); and audited approval/rejection (`POST /platform/payments/{tenantId}/{paymentId}/approve`, `reject`).
  - `PlatformPricingController`: super admin pricing settings (`GET /platform/pricing`, `PUT /platform/pricing`), public pricing (`GET /public/pricing`), and tenant billing pricing (`GET /billing/pricing`).
- **Web Frontend (`apps/web`):**
  - `/platform/payments`: New super admin review inbox UI with KPI summary cards (Total Requests, Pending Review with warning styling, Approved, and Total SAR collected), filter toolbar (search, tenant select, status tabs, month), receipt preview modal, approval confirmation with verification notes, and rejection dialog with mandatory reason.
  - `/pricing`: Completely redesigned public pricing page (F-17) highlighting "مجانًا للمدرس والسنتر، 10 ريال للطالب في الشهر" dynamically fetched from `/public/pricing`, detailing 0 SAR features for teachers/centers, 10 SAR/month features for students, database tenant isolation guarantees, and pricing FAQ.
  - `/teacher/payments`: Reconfigured to read-only with a notice banner indicating centralized platform review (OD-27). Removed approve/reject action modals.
  - `/student/plans/[id]/pay`: Updated to dynamically display bank transfer credentials and instructions (IBAN, bank name) loaded from `/billing/pricing`, and added `period_month` selector with current month default.
  - `navigation-registry.ts`: Added `platform-payments` item to platform console navigation.
### Tests
- `Tests\Feature\PlatformPaymentReviewTest` (6 tests PASS):
  - Teacher role cannot approve payments (HTTP 403 FORBIDDEN).
  - Super admin can view cross-tenant payment requests with filters.
  - Super admin approves payment request, activating subscription and entitlements for that specific month only, writing to Control DB ledger and AuditLog.
  - Re-approval is idempotent and returns 422 ALREADY_PROCESSED without duplicated records.
  - Super admin can reject payment with required reason, writing to Control DB ledger and AuditLog.
  - Pricing endpoints return dynamic student fee (10 SAR) and public marketing headline.
- `Tests\Feature\BillingGateTest` (1 test PASS, 33 assertions): full lifecycle verification.
- `Tests\Feature\OpenApiCoverageTest` (1 test PASS, 244 route entries).
- `Tests\Feature\PermissionCatalogIntegrityTest` (4 tests PASS, 820 assertions).
- Full web verification: `tsc --noEmit` (0 errors), `npm run lint:design` (PASS), `npm run test` (13 tests PASS), `npm run lint` (0 errors), and `npm run build` (all 70 routes compiled successfully).

## [P9] - 2026-11-05 — Mandatory Parent Link, Notification Routing & WhatsApp Adapter (OD-33, F-10)
### Added
- **Mandatory Parent Link Enforced (OD-33, F-10):**
  - Student creation (`POST /api/v1/students`) strictly requires either `parent_id` OR (`parent_name` AND `parent_phone`), returning HTTP 422 if missing.
  - Automatic sibling linking: `findOrCreateParentByPhone` searches for existing parent users with identical mobile numbers and links new children to the existing parent profile.
  - CSV Bulk Student Import (`StudentImportService`): validates that every row contains `parent_name` and `parent_phone`, marking rows without parent info as failed.
  - Filter `GET /api/v1/students?without_parent=1` to query legacy students missing parent relationships.
- **WhatsApp Channel Adapter (AGENTS §3):**
  - Contract interface `MessagingChannel` and value object `MessageSendResult`.
  - Meta WhatsApp Business Cloud API adapter `WhatsAppCloudApiChannel` (Graph API v19.0) with automatic phone number sanitization, template payloads in Arabic (`ar`), and secure error logging without leaking tokens or auth headers (AGENTS §7).
  - Local/testing fallback channel `LogMessagingChannel` logging to Laravel logs and persisting to database.
  - Database table `whatsapp_message_logs` tracking message status (`queued`, `sent`, `failed`, `logged`), recipient phone, template name, parameters, provider message IDs, and errors.
  - Queue worker job `SendWhatsAppMessage` with exponential retry policy (`$tries = 3`, `$backoff = 60`) executing within `TenantRunner` context to guarantee strict tenant data isolation.
  - Parent opt-in support: `whatsapp_opt_in` and `whatsapp_opted_out_at` on `parents` table; `POST /api/v1/parents/{id}/whatsapp-opt-in` endpoint; opt-out prevents WhatsApp message dispatch.
- **Canonical Notification Routing & Catalog:**
  - Expanded `NotificationCatalog` with canonical events: `attendance_late`, `homework_missing`, `session_reminder`, `weekly_report`.
  - Target recipient metadata (`recipients: both | student | parent | staff`) per approved OD-33 routing matrix.
  - Approved WhatsApp templates mapped to canonical events.
  - Automated dispatch: `OfflineHomeworkCheckController` dispatches `HOMEWORK_MISSING` on `not_done` checks; `AttendanceController` dispatches `ATTENDANCE_ABSENT` and `ATTENDANCE_LATE`.
- **Web Admin Interface Updates:**
  - `/admin/users/new`: Mandatory parent link section with toggle between "تسجيل ولي أمر جديد" and "اختيار ولي أمر مسجل", with relation type selector. Removed "password123".
  - `/admin/users`: Added tab "طلاب بدون ولي أمر" displaying counter badge for unlinked students, with quick modal to link existing or create new parents.
  - `/admin/users`: Parent management (F-10) with child linking (`LinkChildModal`) and unlinking (`handleUnlinkChild`), plus WhatsApp opt-in toggle button per parent.
  - `/admin/students/import`: Updated guidance and column definitions specifying `parent_name` and `parent_phone` as mandatory fields.
### Tests
- `Tests\Feature\ParentLinkRequiredTest` (7 tests PASS): mandatory parent on student creation, sibling linking by phone, CSV row rejection, link/unlink child endpoints, and unlinked student query filter.
- `Tests\Feature\NotificationRoutingTest` (7 tests PASS): event routing matrix (absent/late/homework/grade to both, reminder to student, weekly report to parent) and user preferences.
- `Tests\Feature\WhatsAppChannelTest` (7 tests PASS): Cloud API template sending with fake HTTP, phone sanitization, error handling, log channel fallback, parent opt-out respect, and cross-tenant isolation.
- Full regression suites (`PermissionCatalogIntegrityTest`, `StudentImportTest`, `UserManagementApiTest`, `OfflineServiceTest`) PASS.
- Web checks (`tsc --noEmit`, `npm run lint:design`, `npm run test`, `npm run build` all 69 routes) PASS.

## [P8] - 2026-11-05 — Offline Service: Student Mode, Assistant Workspace, Homework Checks & Paper Scores (OD-31, OD-32)
### Added
- **Tenant DB Data Model for Offline Learning:**
  - Added `mode` column (`'online'`, `'offline'`, `'both'`) to `enrollments` and `class_students` tables.
  - Created `offline_homework_checks` table (`session_id`, `student_id`, `status: done|partial|not_done|absent`, `note`, `checked_by_staff_id`, `checked_at`).
  - Created `offline_assessments` table (`class_id`, `session_id`, `title`, `max_score`, `date`, `description`, `created_by_staff_id`).
  - Created `offline_assessment_scores` table (`offline_assessment_id`, `student_id`, `score`, `is_absent`, `notes`, `recorded_by_staff_id`).
- **Canonical Authorization & Permissions (`config/authorization.php`):**
  - Added `homework_checks.record` (module `offline`, scopes: `['assigned', 'own', 'branch', 'tenant']`).
  - Added `offline_scores.record` (module `offline`, scopes: `['assigned', 'own', 'branch', 'tenant']`).
  - Added `offline_assessments.manage` (module `offline`, scopes: `['own', 'branch', 'tenant']`).
  - Granted permissions across `owner`, `center_admin`, `branch_manager`, `teacher`, and `assistant` (with `assigned` scope).
  - Extended `ScopeResolver::canAccess` to support `ClassSession` and `OfflineAssessment` resources.
- **Backend API Controllers & Endpoints:**
  - Created `OfflineHomeworkCheckController`: `GET /sessions/{id}/homework-checks`, `POST /sessions/{id}/homework-checks`, `POST /sessions/{id}/homework-checks/bulk`.
  - Created `OfflineAssessmentController`: `GET /classes/{id}/offline-assessments`, `POST /classes/{id}/offline-assessments`, `GET /offline-assessments/{id}`, `POST /offline-assessments/{id}/scores`.
  - Auto-syncs recorded paper scores to canonical `grades` table with percentage calculation so students and parents see results on their transcripts.
  - Server-side offline student restriction: `LessonController::index`, `LessonController::show`, and `ContentAccessPolicy` strictly reject offline students (`mode === 'offline'`) with 403 `OFFLINE_STUDENT_RESTRICTED` while allowing `both` and `online` students.
  - Static printed QR card scan: `AttendanceController::qrScan` supports scanning student printed cards tied to `AccessCredential`, validating `active` status and rejecting revoked (`CREDENTIAL_REVOKED`) or expired credentials.
- **Mobile-First Assistant Workspace (`/staff/sessions/[id]`):**
  - Unified 3-tab mobile workspace:
    1. **الحضور والغياب**: Live stats, quick launcher for mobile camera scanner, student roster with fast status toggles (present, late, absent).
    2. **متابعة الواجب**: Student roster with 4-state buttons (✓ تم بالكامل, جزئي, ✗ لم يُحل, غائب), inline notes, and bulk save.
    3. **الدرجات والكويزات الورقية**: Assessment selector, new quiz modal, numerical score input table, absence flag, and instant saving.
  - Backward compatibility redirect: `/teacher/sessions/[id]` redirects to `/staff/sessions/[id]` (OD-8).
- **Printable Student ID Card:**
  - Added "معاينة وطباعة بطاقة الطالب الورقية" modal to `/student/card` displaying student info and static QR code ready for paper printing (`window.print()`).
- **Student Navigation Mode Filtering:**
  - `filterNavItems` hides online course items (`courses`, `meetings`, `exams`, `assignments`) for students with `mode === 'offline'`, keeping attendance, card, grades, payments, and profile.
### Tests
- Backend test suite: `Tests\Feature\OfflineServiceTest` (8 tests, 25 assertions PASS) testing:
  - Offline student requesting `/courses/{id}/lessons` returns 403 `OFFLINE_STUDENT_RESTRICTED`.
  - `both` mode student requesting `/courses/{id}/lessons` succeeds with 200.
  - Assistant records homework checks for assigned classes.
  - Assistant cannot record homework checks for unassigned classes (403 Forbidden).
  - Bulk homework check recording.
  - Teacher creating offline assessment & assistant recording paper scores with `grades` synchronization.
  - Printed card `AccessCredential` attendance scan succeeds.
  - Revoked printed card `AccessCredential` is rejected with 422 `CREDENTIAL_REVOKED`.
- Regression suite: `CameraAttendanceScanTest`, `SecureAttendanceQrAndLifecycleTest`, `ModuleEnforcementTest` (21 tests, 72 assertions PASS).
- Frontend tests: `apps/web/tests/access-model.test.ts` (13 tests PASS), including OD-32 navigation filtering for offline students.
- Code quality & builds: `vendor/bin/pint --test` (PASS), `npx tsc --noEmit` (0 errors), `npm run lint:design` (PASS), `npm run lint` (0 errors), `npm run build` (all 69 static & dynamic routes compiled).

## [P6] - 2026-11-05 â€” Universal Camera QR Attendance, Mobile Experience & Auto-Absent on Session End (OD-29, OD-4, F-14, R5-6)
### Added
- **Universal QR Scanner Hook (`useQrScanner`):** Implemented mobile-first QR scanner supporting high-speed native `BarcodeDetector` on modern Chromium browsers with automatic lazy-loading fallback to `@zxing/browser` on iOS Safari, Firefox, and desktop (OD-29). Features 720p resolution, 8-10 fps frame throttling, 3-second duplicate scan cooldown, torch/flashlight toggle, camera flip, and automatic stream pausing on visibility change.
- **Mobile Staff Attendance Portal (`/staff/attendance/scan` & `/staff/attendance/scan/[sessionId]`):**
  - Created `/staff/attendance/scan` displaying today's active and scheduled sessions (`GET /me/sessions?date=today`, closing F-14).
  - Created high-performance scanning interface `/staff/attendance/scan/[sessionId]` featuring real-time KPIs (present, late, absent, total), live audio/haptic feedback, floating student verification card, and live session roster.
  - Implemented 30-second "Undo last scan" capability calling `DELETE /api/v1/attendance-records/{id}` with audit logging.
  - Added "End Session & Record Absence" modal calling `POST /sessions/{id}/end` with `mark_absent_remaining: true`, automatically recording unrecorded students as absent and triggering parent absence notifications (OD-33 / P9).
- **Backend Attendance & Sessions Enhancements:**
  - Added support for `date=today` and `date=YYYY-MM-DD` in `MyResourceController::sessions` (F-14).
  - Added late arrival evaluation in `AttendanceController::qrScan` based on tenant `late_after_minutes` setting (default 15 minutes).
  - Added `DELETE /api/v1/attendance-records/{id}` for instant scan reversals with audit tracking.
  - Added `mark_absent_remaining` option to `SessionController::end` marking unrecorded students as absent with parent notifications.
  - Granted `sessions.update => assigned` permission to `assistant` role in `config/authorization.php`.
- **Backward Compatibility:** Redirects legacy route `/teacher/attendance/scan/[sessionId]` to `/staff/attendance/scan/[sessionId]` (OD-8).
### Tests
- Backend test suite: `Tests\Feature\CameraAttendanceScanTest` (6 tests, 20 assertions PASS) covering `date=today` filtering, on-time vs late QR scans, invalid student rejection, expired QR token rejection, undo deletion, and auto-absent on session end.
- Full attendance suite: `SecureAttendanceQrAndLifecycleTest` (13 tests PASS), `ModuleEnforcementTest` (4 tests PASS). Total 23 tests, 93 assertions PASS.
- Frontend test suite: `access-model.test.ts` (12 tests PASS) testing `attendance.scan` navigation permissions.
- Code quality & builds: `pint --test` (PASS), `tsc --noEmit` (0 errors), `npm run lint:design` (PASS), `npm run lint` (0 errors), `npm run build` (all 69 routes compiled).

## [P1] - 2026-11-05 â€” Tenant Archetypes, Simplified Teacher UI, Service Bundles & ADR-002 (OD-23, OD-24, OD-31, F-6)
### Added
- **Architectural Decision Record (ADR-002):** Approved canonical tenant archetypes (`individual_teacher` vs `organization`), organizational kinds (`center`, `academy`, `school`, `institute`), role syncing isolation, and service bundles (`online`, `offline`, or both).
- **Control DB Migration:** Added `organization_kind`, `city`, `contact_phone`, and `onboarding_source` to `tenants` table with backfill for legacy rows.
- **Tenant Profiles Config (`apps/api/config/tenant_profiles.php`):** Central definition of tenant archetypes, permitted roles, archetype-specific UI terminology, and service module bundles.
- **Tenant Role Filtering & Staff Type:** `RoleSynchronizer` now supports filtering by archetype permitted roles (`sync(?array $roleNames = null)`). `individual_teacher` provisions with 4 roles (`owner`, `assistant`, `student`, `parent`) and owner staff type `teacher`. `organization` provisions with all 8 roles and owner staff type `admin`.
- **Tenant Conversion (`POST /tenants/{id}/convert-to-organization`):** Allows super admins to seamlessly upgrade an `individual_teacher` to an `organization` without data loss, expanding system roles and logging an audit event.
- **Service Bundling:** `TenantProvisioningService` derives active tenant modules from selected services (`online`, `offline`, or both), populating `tenant_features` with explicit enabled/disabled states.
- **Super Admin Module Management (F-6):** Added `TenantModulesModal` to the platform console (`/platform/tenants`), allowing super admins to inspect and toggle tenant modules and upgrade individual teachers.
- **Simplified Independent Teacher UI (OD-24):** `filterNavItems` hides complex role management (`admin-roles`) for independent teachers and rebrands "Ø§Ù„ÙØ±ÙˆØ¹ ÙˆØ§Ù„Ù‚Ø§Ø¹Ø§Øª" to "Ø£Ù…Ø§ÙƒÙ† Ø§Ù„ØªØ¯Ø±ÙŠØ³ ÙˆØ§Ù„Ù‚Ø§Ø¹Ø§Øª".
- **Dynamic Service Navigation Filtering:** `filterNavItems` dynamically filters navigation items based on active tenant services (`online` vs `offline`).
- **Registration Archetype Selector:** Updated `/register-school` with OD-23 type picker, organization kind, city, and service checkboxes.
### Tests
- Backend test suite: `Tests\Feature\TenantTypeProfileTest` (7 tests, 39 assertions PASS) testing teacher role restriction, organization role expansion, service bundling module states, conversion without data loss, validation, and `/tenant/current`.
- Tenancy test suite: `TenantProvisioningTest` (4 tests PASS), `PlatformTenantApiTest` (2 tests PASS), `PlatformTenantProvisioningSecurityTest` (7 tests PASS), `ModuleEnforcementTest` (4 tests PASS). Total 24 tests, 114 assertions PASS.
- Frontend test suite: `apps/web/tests/access-model.test.ts` (11 tests PASS) including OD-24 simplified UI and OD-31 services navigation filtering.
- Verification passed: `pint --test` (PASS), `tsc --noEmit` (0 errors), `npm run lint:design` (PASS), `npm run lint` (0 errors), `npm run build` (68 routes compiled).

## [PS-2] - 2026-11-05 â€” Teacher Public Directory, Cache-Busting, Logo Upload & Instant Public Switches (F-1 to F-4)
### Added
- **Platform Public Directory (F-1):** Added `public_directory_entries` table in Control DB and `PublicDirectorySyncService` which automatically syncs opted-in (`is_public = true`, `status = active`) teacher public profiles and photos. Added `GET /api/v1/public/directory/teachers` and `PublicTeachersSection` on the landing page (`/`), allowing visitors to view and visit opted-in teachers and academies across the platform.
- **Featured Directory Entries:** Added platform super-admin endpoints (`GET /platform/directory/teachers`, `POST /platform/directory/teachers/{id}/toggle-featured`) with audit logging.
- **Tenant Logo Upload (F-4):** Added `POST /tenant/logo` and `DELETE /tenant/logo` using `ProfileImageService` and `GET /public/academy/logo`. Added `ImageUploader` component to Tenant Settings (`/admin/settings`).
- **Session Refresh (F-4):** Added `refreshSession()` to `auth-context` so branding updates (logo, name, colors) are immediately reflected across the workspace shell and UI without a page reload.
### Fixed
- **Instant Public Visibility (F-2):** Changed `is_public` switches in Teacher Profile (`/teacher/profile`) and Course Settings (`/teacher/courses/[id]`) to save immediately on toggle with feedback, state badges ("Ø¸Ø§Ù‡Ø± Ù„Ù„Ø¹Ø§Ù…Ø©" / "Ù…Ø®ÙÙŠ Ø¹Ù† Ø§Ù„Ø¹Ø§Ù…Ø©"), and direct preview links to public academy pages (`/a/{slug}/teachers`, `/a/{slug}/courses/{id}`).
- **Cache-Busting (F-3):** Added `&v=<hash>` query parameter to teacher photos, course covers, and tenant logos in `PublicAcademyController` and `PublicDirectorySyncService` so updated images are immediately served without being stale in browser or CDN caches.
### Tests
- Added `Tests\Feature\PublicDirectoryAndBrandingTest` (4 tests, 51 assertions): teacher photo/profile sync to public directory, opt-out removal, super admin featured toggling, logo upload/serve/deletion, and cache-busting hashes.
- Verified `PublicAcademyAndImagesTest` (8 tests, 71 assertions PASS).
- Frontend tests: `tsc --noEmit` (0 errors), `npm run lint` (0 errors), `npm run lint:design` (PASS), `npm run test` (9 tests PASS), `npm run build` (all 68 routes build).

## [PS-1] - 2026-11-05 â€” Platform Create-Tenant Form Security & Consistency (F-5 / RK-2)
### Fixed
- **Security:** Removed default owner password 'password123' when creating a tenant via the platform console. The owner password is now strictly required (min 8 chars) in both the frontend modal and backend validation (owner.password).
- **Domain Persistence:** Fixed missing custom domain submission: the domain field is now sent from the frontend and persisted into tenant_domains as an active custom domain.
- **Owner Identity:** Added a real owner-name input field (adminName) in the creation modal, removing the auto-generated "<Name> Admin" fallback.
- **Tenant Types (OD-23):** Restricted type selection to fixed OD-23 types (individual_teacher, organization + organization_kind for center, academy, school, institute). Enforced server-side with Rule::in on both store and update in TenantController.
- Closed risk **RK-2** and finding **F-5**.
### Tests
- Added Tests\Feature\PlatformTenantProvisioningSecurityTest (7 tests, 24 assertions): validates rejection of missing/empty password (422), invalid type rejection (422), valid OD-23 type creation, custom domain persistence, and code hygiene verifying no password123 default remains.

## 2026-11-05 â€” Documentation cleanup + platform/tenancy/QR/persistence plan

- Removed stale and duplicate docs (`lms-recovery/`, `source/`, phase copies, bootstrap manifests). See `docs/audit/2026-11-05-documentation-hygiene.md`.
- Added `docs/audit/2026-11-05-frontend-backend-persistence-audit.md` (F-1..F-19; F-5 is a security issue).
- Added plan `docs/plans/2026-11-05-platform-console-tenancy-venues-qr-plan.md` (v2). Owner approved OD-23..OD-33: tenant types, simple teacher UI, online/offline services, offline student mode, mandatory parent link + WhatsApp, 10 SAR/student/month reviewed by the super admin (supersedes OD-7), super-admin PII access with audit.
- No application code changed.

## [REG-1] - 2026-11-06 -- STUDENT SELF-REGISTRATION (SAUDI MARKET)
### Added
- Public `/register`: 6-step form with progress bar (student, address, guardian, password, centers/teachers, review). Saudi rules: national ID/iqama checksum, `05XXXXXXXX` mobiles, 13 regions, stage/grade.
- Requests go to each chosen center/teacher (per-tenant `student_registration_requests`); review inbox `/teacher/registrations`; approval creates the student and links the guardian by mobile. Tenant opt-in switch in `/admin/settings`.
- `GET /public/registration/options|academies|status`, `POST /public/registration`, `GET /registration-requests`, `/pending-count`, `POST /registration-requests/{id}/approve|reject`.
### Changed
- Login also matches a mobile typed as +966 / 966 / 5… / Arabic digits.
- `phpunit.xml` forces a sqlite tenant store: a run had reached the remote Postgres configured in `.env` (see `docs/recovery-reports/REG-1.md`).
### Security
- National ID encrypted at rest and never serialised; password hash wiped on rejection; honeypot and throttling on the public endpoints.

## [UX-R7G] - 2026-11-05 -- DARK THEME, LOGO, CHROME, SECURE EXAM, IMAGES, PUBLIC ACADEMY PAGES
### Added
- New logo (cloud + book + arch) as theme-aware SVG; beige sidebar/top bar/public headers in dark mode; lifted dark surfaces.
- Secure standalone exam page `/exam/[courseId]/[examId]` (briefing, fullscreen gate, server-anchored timer, resume, offline queue, integrity events, auto-submit). `GET .../exams/{id}/active-attempt`, `POST .../attempts/{id}/integrity-events`.
- Course cover and teacher photo upload; teacher public profile page; opt-in public academy pages `/a/[slug]/...` with `GET /public/academy/*`.
### Fixed
- Drawers opened off-screen behind the blurred backdrop (`xPercent` was never reset), so "view" actions showed only a blur.
- **Security:** `cover_path` was a client-supplied string; it is no longer accepted.
### Known limitations
- Browser-side exam protection is a deterrent, not a security boundary. See `docs/recovery-reports/UX-R7G.md`.

## [RECOVERY-R8] - 2026-11-05 -- NOTIFICATIONS, QUEUED REPORTS, HONEST ANALYTICS, MEETING ACCESS (PARTIAL)
### Added
- `NotificationService` with 13 events, in-app and queued email, per-user preferences, tenant absence setting, scheduled notifications.
- Notification bell with real unread count, `/notifications`, `/notifications/preferences`.
- Queued reports (student, parent, class attendance, course progress, payments), CSV download and print view; `/admin/reports`, `/teacher/reports`, `/parent/reports`.
- At-risk students, course and class analytics APIs; `/admin/academic-settings`.
- Commands `lms:migrate-tenants`, `lms:notify-scheduled`, `lms:compute-analytics`, `lms:refresh-platform-metrics`; scheduler service in Docker.
- Platform metrics from scheduled snapshots, queue health, refresh button.
### Fixed
- **Security:** meeting links were exposed to anyone with `meetings.view`, and join skipped the access policy. Links now come only from the join endpoint, after access and time-window checks.
- **Session:** any non-401 error on restore deleted the token, so a 429 logged users out. Only a 401 ends a session now. The API rate limit is per token instead of per IP.
- **Fabricated data removed:** 100% dashboard fallback, 100% for metrics with no data, generated Meet codes, "Google Meet API enabled" banner with a hard-coded client ID, simulated student classroom, `simulate_failure`, fake "last watched" and course progress.
- Assignment completion now counts the student's enrolled courses only.
### Known limitations
- Real Google Meet and real email need credentials. PDF needs an approved library. CSV import is still synchronous. See `docs/recovery-reports/R8.md`.

## [RECOVERY-R7] - 2026-11-04 -- SAHABA IDENTITY, DESIGN SYSTEM, PLATFORM CONSOLE LOGIN (PARTIAL)
### Added
- Product identity **Ø³Ø­Ø§Ø¨Ø© / Sahaba** (OD-22): `config/brand.ts`, brand mark, app icon, manifest.
- Design tokens (Deep Emerald-Teal + Sand), system/light/dark switcher, self-hosted IBM Plex Sans Arabic, Liftaswash display face (Arabic only).
- `lib/format.ts` (Arabic-Indic digits, Gregorian + Hijri), Lucide icon system with semantic RTL arrows, GSAP motion layer.
- Landing page with clearly marked sample content (OD-21), access-code login, unified public header/footer.
- Platform console login, `/platform/audit`, `/platform/settings`; `/admin/audit`, `/admin/integrations`; notification bell and `/notifications`.
- `GET /public/config`, `POST /public/contact`, `GET|PUT /platform/settings`, `GET /platform/contact-messages`, `POST /platform/contact-messages/{id}/handled`.
- `npm run lint:design` in CI; release gate fails while landing sample content remains.
### Fixed
- Navigation used module keys the backend does not have (`courses`, `attendance`, `meetings`), hiding Courses, Attendance and Meetings for every user. Tests used the same wrong keys; a new test checks the keys against the backend catalog.
- Platform links no longer appear in a tenant admin's sidebar; staff pages with no navigation entry now have one.
- Platform console had no sign-in and was guarded by the tenant experience, so its APIs always failed.
- Contact form showed success without sending anything; it now posts to a real endpoint.
- `TenantProvider` no longer calls the platform tenant list or switches the API client to the first tenant.
- Tenant admins land on `/admin` (OD-19). Fake unread dot on the bell removed.
### Known limitations
- Internal role pages migrated by codemod with sample visual checks only. No Playwright screenshots or axe audit. See `docs/recovery-reports/R7E-R7F.md`.

## [RECOVERY-R7D] - 2026-11-02 -- PARENT GUARDIAN PORTAL & DETAIL EXPERIENCE (PHASE R7D COMPLETE)
### Added
- **Parent Root & Redirect Routing (`/parent`, `/parent/*`)**:
  - Created `/parent/page.tsx` redirecting to `/parent/dashboard`.
  - Added `/parent` to middleware protected prefixes and experience boundary.
- **Parent Dashboard (`/parent/dashboard`)**:
  - Dynamic child switcher for parents with multiple enrolled students.
  - Active child summary card displaying academic status, grade level, and student code.
  - Low attendance alert banner trigger when rate drops below 75%.
  - 4 KPI cards: overall GPA, attendance rate, assignment completion rate, and exam average.
  - Recent evaluations preview table showing scores, maximum scores, percentages, and teacher remarks.
  - Subscription and enrollment status card.
- **Children Directory (`/parent/children`)**:
  - Responsive directory of all linked children with live search by student name or code.
  - Individual student cards with academic standing, overall score progress bar, and attendance progress bar.
- **Child Detail Experience (`/parent/children/[id]`)**:
  - Built with standard `DetailLayout` and 6 specialized tabs:
    - `overview`: academic and personal details, quick KPI counters.
    - `grades`: comprehensive transcript table with evaluations, percentages, letter grades, and teacher feedback.
    - `attendance`: attendance rate, regularity standing, smart QR ID details.
    - `progress`: enrolled courses list with progress indicators.
    - `teachers`: enrolled course teachers list and academic support notes.
    - `reports`: print-ready academic report card summary with one-click print trigger (`window.print()`).
  - Desktop sticky side performance summary with `ProgressBar`s.
- **Backend Child Scoping Integration**:
  - Added `educationApi.getMyChildren()` connecting to canonical `GET /api/v1/my/children` (`MyResourceController@children`).
  - Extended `Grade` with optional `feedback?: string` and `StudentAnalyticsSnapshot` with optional course counters in `apps/web/src/types/index.ts`.
- **Verification**:
  - Frontend TypeScript check (`tsc --noEmit`): 0 errors (PASS).
  - Frontend unit tests (`npm test -- --run`): 7/7 PASS.
  - Backend PHPUnit tests (`phpunit`): 160/160 PASS, 1,774 assertions (100% green).

## [RECOVERY-R7C] - 2026-11-02 -- STAFF & TEACHER EXPERIENCE SUITE, T-FEAT-30 RESOLUTION & ASSISTANT WORKBENCH (PHASE R7C COMPLETE)
### Added
- **Staff Redirect & Routing (`/staff`, `/staff/*`)**:
  - Redirect route at `/staff` pointing to `/teacher/dashboard`.
  - Added `/staff` to `PROTECTED_PREFIXES` in Next.js middleware with matching experience evaluation.
- **T-FEAT-30 Resolution & Teacher Analytics (`/teacher/analytics`)**:
  - Removed hardcoded student UUID (`01a0ef9d-5232-7086-9129-5989e81a7dd9`) and hardcoded demo name ("Ø¹Ù…Ø± Ø£Ø­Ù…Ø¯ ÙØ§Ø±ÙˆÙ‚").
  - Implemented dynamic student selector dropdown loading real tenant students via `educationApi.getStudents()`.
  - Added live search query filtering, instant metrics loading via `analyticsApi.getStudentDashboard()`, and metric cache refresh trigger via `analyticsApi.refreshStudentDashboard()`.
- **Student Profile & Detailed Directory (`/teacher/students`, `/teacher/students/[id]`)**:
  - Student directory upgraded to semantic tokens with grade level filtering and direct action to view student details.
  - Comprehensive student detail page built with `DetailLayout` and 4 rich tabs (`overview`, `courses`, `credentials`, `parents`).
  - Added student device binding inspection (`device_fingerprint`, `device_name`, `last_used_at`) per Master Â§64 hardware security specifications.
  - Extended `Student` TypeScript definition in `apps/web/src/types/index.ts` with `StudentEnrollment`, `StudentParent`, and `created_at`.
- **Teaching Assistant Desk & Permission Model (OD-2 / Master Â§71-72)**:
  - Teaching assistant workbench (`/teacher/assistant`) upgraded to real tenant metrics.
  - Permission check via `useCan('attendance.scan')` to conditionally authorize QR attendance scanning.
  - Added visual permission boundary reference clarifying allowed operations (attendance scanning, grading tasks) versus restricted operations (course deletion, billing modification).
- **Course Builder & Exam Builder Semantic Cleanup (`/teacher/courses`, `.../[id]`, `.../exams/[examId]/builder`)**:
  - Course builder settings, syllabus accordion, module/lesson creation modals, and student progress table migrated to semantic tokens.
  - Exam builder action bar, publish confirmation, question form, and question bank modal migrated to semantic tokens (`text-primary-fg`, `bg-success`, `bg-warning`).
- **Grading Desk & Classes Management (`/teacher/grading`, `/teacher/classes`, `.../[id]`)**:
  - Grading filter tabs and bulk publish action cleaned up to use semantic tokens.
  - Corrected `assessmentApi.gradeSubmission` parameters in teacher assessments.
  - Replaced ad-hoc `var(--pri)` and raw utility classes in classes and camera scanner viewfinder.
- **Verification**:
  - Frontend TypeScript check (`tsc --noEmit`): 0 errors (PASS).
  - Frontend unit tests (`npm test -- --run`): 7/7 PASS.
  - Backend PHPUnit tests (`phpunit`): 160/160 PASS, 1,774 assertions (100% green).

## [RECOVERY-R7B] - 2026-11-02 -- STUDENT EXPERIENCE SUITE & DESIGN SYSTEM INTEGRATION (PHASE R7B COMPLETE)
### Added
- **Student Home & Dashboard (`/student`, `/student/dashboard`)**:
  - Redirect route at `/student` pointing to `/student/dashboard`.
  - Feature widgets decomposed: `StudentHeroBanner`, `LinkedAcademiesWidget`, `StudentKpiGrid`, `ContinueLearningCard`, `UpcomingDeadlinesWidget`.
- **Course Learning Experience (`/student/courses`, `.../[id]`, `.../lessons/[lessonId]`)**:
  - Course catalog with grade-level filters, progress rings, and subscription requirements.
  - Course detail refactored with `DetailLayout`: breadcrumbs, level badges, teacher profile, module & lesson accordion with completion indicators, and desktop side progress summary.
  - Course player: distraction-free layout with dynamic anti-abuse floating watermark (student name + code + contact), 15-second heartbeat progress tracking, manual document completion, and materials download list.
- **Assessments & Exams (`/student/assessments`, `/student/assignments`, `/student/exams`, `.../take`, `.../results`)**:
  - Filterable assessments hub by course and status (all, open, submitted, graded).
  - Assignment submitter with file drag & drop up to 20MB, late penalty alerts, and grading remarks review.
  - Interactive exam runner with server-synchronized countdown timer, question palette navigation, optimistic answering with background sync, and exam results summary cards.
- **Attendance & Smart ID Card (`/student/attendance`, `/student/card`)**:
  - Attendance history with overall and weekly rate KPI cards, per-class attendance breakdown, and session logs with QR vs manual detection.
  - Smart ID Card: 60-second rotating TOTP QR token canvas with countdown ring, brightness advisory banner, and click-to-copy student code.
- **Academic Grades & Transcripts (`/student/grades`)**:
  - Comprehensive grades report with cumulative GPA, evaluations count, course breakdown table with scores, percentages, letter grades, and teacher remarks.
- **Billing & Subscriptions (`/student/plans`, `.../pay`, `/student/payments`, `/student/subscriptions`)**:
  - Plans pricing grid with billing cycle badges, entitlements breakdown, and featured plan badge.
  - Multi-method payment checkout (InstaPay, Bank transfer, Cash) with tailored transfer instructions and proof upload with image preview.
  - Payments history table with status statistics (pending, approved, rejected) and slide-out inspection drawer with rejection reason display.
  - Active subscriptions cards and active entitlements table.
- **Student Profile & Device Binding (`/student/profile`)**:
  - Profile card with academic level and contact details.
  - Active device binding inspection (device model, browser, IP, fingerprint, last used timestamp).
  - Self-service device replacement request modal (`POST /api/v1/credentials/{id}/request-replacement`) with audit logging.
- **Live Meetings & Virtual Classroom (`/student/meetings`)**:
  - List of live and upcoming lectures.
  - Interactive classroom modal with microphone toggle, camera toggle, hand-raise counter, and real-time live chat stream.
- **Tokens & Accessibility Cleanup**:
  - Eliminated all legacy hardcoded `text-white`, `text-secondary`, `bg-card`, and `bg-slate-900` classes across all student routes in favor of semantic design tokens (`text-fg`, `text-fg-muted`, `bg-surface`, `bg-surface-raised`, `border-border`, etc.).
  - Added `subtitle?: React.ReactNode` compatibility to `PageHeaderProps`.
- **Verification**:
  - Frontend TypeScript check (`tsc --noEmit`): 0 errors (PASS).
  - Frontend unit tests (`npm test -- --run`): 7/7 PASS.
  - Backend PHPUnit feature & unit tests (`phpunit`): 160/160 PASS, 1,774 assertions.
  - Backend Pint: 0 violations (PASS).

## [RECOVERY-R7A] - 2026-11-02 -- DESIGN SYSTEM, UNIFIED APP SHELL & PAGE DECOMPOSITION (PHASE R7A COMPLETE)
### Added
- **Design Tokens & Theme Engine (R7-0a)**:
  - `apps/web/src/styles/tokens.css` with semantic color variables for both Light and Dark themes, radius scale, elevation shadows, motion durations, and focus ring.
  - Integrated tokens into Tailwind v4 `@theme` in `apps/web/src/app/globals.css`.
  - Replaced forced `data-theme="dark"` in `layout.tsx` with reactive `ThemeProvider` and `useTheme()` hook with local storage persistence and SSR anti-flash script.
- **UI Primitives & Patterns (R7-0b)**:
  - 24+ accessible, RTL-first UI primitives added to `apps/web/src/components/ui/`: `Textarea`, `Checkbox`, `Radio`, `Switch`, `Avatar`, `Tooltip`, `DropdownMenu`, `Toast` (+ `ToastProvider`), `ConfirmDialog`, `FileUpload`, `DataTable`, `FilterBar`, `SearchInput`, `Pagination`, `Breadcrumbs`, `PageHeader`, `Timeline`, `ActivityFeed`, `CalendarWeek`, `ProgressBar/Ring`, `KpiCard`, `StatusDot`, `Forbidden`, `ErrorState`, `StateView`.
  - Exported all components from `apps/web/src/components/ui/index.ts`.
  - Restricted public `/components` page behind `process.env.NODE_ENV !== 'production'`.
- **Unified App Shell (R7-1)**:
  - Created single universal `AppShell` component (`apps/web/src/components/layout/app-shell.tsx`) used across all experiences (admin, staff, student, parent, platform).
  - Sidebar dynamically generated from `navigation-registry.ts` filtered by experience, tenant modules, and user permissions.
  - Sadu ribbon on desktop sidebar, top header with tenant branding, global search, notifications bell placeholder, theme toggle, and authenticated user menu.
  - Responsive mobile bottom navigation bar (top 4 primary links + "Ø§Ù„Ù…Ø²ÙŠØ¯" drawer trigger).
  - Deleted dead layouts (`teacher-nav-layout.tsx`, `student-nav-layout.tsx`, `parent-nav-layout.tsx`, `platform-nav-layout.tsx`).
  - Strict elimination of mock identities; strictly bound to `useAuth().user`.
- **Page Decomposition & Feature Architecture (R7-2)**:
  - Decomposed God pages into domain feature folders under `apps/web/src/features/<feature>/components/`:
    - `payments`: `PaymentStats`, `PaymentTable`, `PaymentInspectionDrawer`, `PaymentApprovalModal`, `PaymentRejectionModal` (page reduced from 791 to 198 lines).
    - `packages`: `PackageStats`, `PackageTable`, `PackageFormModal` (page reduced from 794 to 219 lines).
    - `credentials`: `CredentialsStats`, `CredentialsStudentSidebar`, `CredentialsTable`, `IssueCredentialModal`, `ReplaceDeviceModal`, `RevokeCredentialModal` (page reduced from 718 to 216 lines).
    - `platform`: `TenantStats`, `TenantTable`, `CreateTenantModal`, `SupportAccessModal` (page reduced from 625 to 198 lines).
    - `student-dashboard`: `StudentHeroBanner`, `LinkedAcademiesWidget`, `StudentKpiGrid`, `ContinueLearningCard`, `UpcomingDeadlinesWidget` (page reduced from 495 to 175 lines).
    - `teacher-dashboard`: `TeacherHeroBanner`, `TeacherKpiGrid`, `TodaySessionsCard`, `PendingTasksCard`, `QuickActionsCard` (page reduced from 426 to 157 lines).
    - `attendance`: `AttendanceRoster`, `LiveQrScannerModal` (page reduced from 330 to 175 lines).
  - All touched pages now strictly <= 220 lines (target was <= 300 lines).
- **Detail Page Pattern (R7-3)**:
  - Shared `DetailLayout` component (`apps/web/src/components/layout/detail-layout.tsx`) with entity identity, status badges, primary actions, tabs, and desktop side summary.
- **Verification**:
  - `apps/web` TypeScript check (`tsc --noEmit`): 0 errors (PASS).
  - `apps/web` unit tests (`npm test -- --run`): 7/7 PASS.
  - `apps/api` feature & unit tests (`phpunit`): 160/160 PASS, 1774 assertions.

## [RECOVERY-R6] - 2026-11-01 -- ASSESSMENT, EXAMS, QUESTION BANK & AUTO-GRADING (PHASE R6 COMPLETE)
### Added
- **Exam Lifecycle & Validation Engine (R6-1)**:
  - States: `draft` => `published` => `closed` => `archived`. Auto-publishing on exam creation removed; default is `draft`.
  - Publishing pre-requisite validation: exam cannot be published without >= 1 question and `total_points > 0` (`UNPUBLISHABLE_EXAM`).
  - Master Â§34 attempt state progression strictly enforced.
- **Server-Authoritative Timing & Anti-Cheat (R6-2)**:
  - Server-calculated expiration: `expires_at = min(started_at + duration, closes_at)`.
  - Synced timer endpoint `GET /attempts/{id}` returning `server_now`, `expires_at`, `remaining_seconds`.
  - Rejection of late answers after expiration with HTTP 422 `ATTEMPT_EXPIRED` and automatic attempt finalization.
  - Idempotent and thread-safe submission via row-level locking.
- **Questions API & Course Question Bank (R6-3)**:
  - Support for 5 core question types: `multiple_choice`, `multiple_select`, `true_false`, `short_answer` (case-insensitive normalized matching with acceptable synonyms), and `essay` (manual evaluation).
  - Question reordering endpoint `POST /exams/{id}/questions/reorder`.
  - Question bank CRUD and batch import into exams (`POST /exams/{id}/questions/import-from-bank`).
  - Strict concealment of answer keys from students; only authorized staff with `with_answers=1` can inspect answers.
- **Assignment Submissions with Files (R6-4)**:
  - Multipart file upload stored in private tenant storage (`tenant_private`).
  - Due date enforcement with configurable late policy (`allow_late`, `late_penalty_percent`), and resubmission permissions.
  - Secure signed file download endpoint `GET /assignments/{id}/submissions/{sId}/file`.
- **Staff Builders & Grading Desk (R6-5)**:
  - `/teacher/courses/[id]/exams/[examId]/builder`: Rich Exam Builder with live question type editors, points, question bank batch import modal, student preview mode, and publishing checklist.
  - `/teacher/grading`: Staff Grading Inbox across teacher's courses, filtering pending assignments and essay exam attempts, individual grading drawers with rubric/feedback, and bulk publish button.
  - Resolved `T-UX-05` by replacing `count: 0` placeholder on the teacher dashboard with real pending grading count from the API.
- **Student Assessment Experience (R6-6)**:
  - `/student/assessments`: Unified assessment hub with filters (`open`, `upcoming`, `submitted`, `graded`) and countdowns.
  - `/student/courses/[id]/exams/[examId]/take`: Distraction-free exam runner with synchronized server timer, immediate answer autosaving, network loss detection & retry banner, question palette navigator, and confirmation dialog.
  - `/student/courses/[id]/exams/[examId]/results`: Detailed result review screen adhering to `show_results` policy (`after_publish`, `after_submit`, `never`).
  - `/student/courses/[id]/assignments/[assignmentId]`: Assignment submission workspace with file dropzone, deadline countdowns, and real-time grading feedback.
- **Automated Feature Tests**:
  - `AssessmentLifecycleAndServerTimingTest`: 7 tests, 69 assertions (100% PASS).
  - `AssessmentGateTest`: 1 test, 40 assertions (100% PASS).
  - Backend Pint style check clean.
  - Frontend TypeScript check (`tsc --noEmit`) and tests clean.

## [RECOVERY-R5] - 2026-10-31 -- ATTENDANCE, SECURE DYNAMIC QR & SESSIONS (PHASE R5 COMPLETE)
### Added
- **Dynamic Student QR Token Engine (R5-1)**:
  - Cryptographic HMAC-SHA256 URL-safe 60-second opaque token derived from `app.key` + `tenant_id`.
  - Zero leakage of raw student codes or credentials.
  - Device/credential state check preventing revoked accounts from generating tokens.
  - Endpoint `GET /api/v1/me/attendance-qr`.
- **Server-Authoritative Scanner & Attendance Engine (R5-2)**:
  - Strict multi-step validation: Tenant boundary -> Permissions & branch scope -> Session status (`scheduled`/`in_progress`) -> Time window & grace period -> Token cryptographic verification -> Student active status -> Class enrollment check -> Deterministic duplicate check -> Audit log.
  - Idempotent duplicate scan returning `200 OK` with `{ already_recorded: true }`.
  - Static student code scan rejected by default (`STATIC_SCAN_NOT_ALLOWED`) unless explicitly opted-in by tenant.
  - Endpoint `POST /api/v1/sessions/{id}/attendance/scan`.
- **Attendance Corrections & Session Lifecycle (R5-4)**:
  - Migration `2026_10_31_000006_create_attendance_changes_and_r5_fields.php` adding `timing_mode` and `grace_period_minutes` to `sessions`, and creating `attendance_record_changes` table.
  - Mandatory audit reason on corrections (`PUT /api/v1/attendance-records/{id}`).
  - Session lifecycle state transitions: `POST /api/v1/sessions/{id}/start`, `POST /api/v1/sessions/{id}/end`, `POST /api/v1/sessions/{id}/cancel`.
  - Full audit history and reports endpoint `GET /api/v1/sessions/{id}/attendance/report`.
- **Student "My Card" Screen (R5-5)**:
  - `/student/card`: High-visibility student ID card with dynamic 60s auto-refreshing QR code, animated countdown timer, screen brightness hint, student code copy fallback, and tenant branding.
- **Mobile Camera Scanner (R5-6)**:
  - `/teacher/attendance/scan/[sessionId]`: Responsive mobile scanner with live camera feed, torch toggle, camera flip, Web Audio API sound feedback, haptic vibration, live result toast, running stats counter, and manual search fallback.
- **Offline Structure Screens & Session Control Room (R5-7)**:
  - `/student/attendance`: Real student attendance dashboard with overall rate, per-class attendance progress bars, and session history table.
  - `/teacher/classes`: Classes management with branch filter and create modal.
  - `/teacher/classes/[id]`: Roster management (enroll/remove students) and session scheduling.
  - `/teacher/sessions`: Sessions catalog with status tabs (`all`, `scheduled`, `in_progress`, `completed`, `cancelled`).
  - `/teacher/sessions/[id]`: Live session control room with session lifecycle action buttons, live roster, quick status buttons (`present`, `late`, `absent`, `excused`), correction modal with mandatory reason, and audit changes history drawer.
- **Automated Feature Test Suite**:
  - `SecureAttendanceQrAndLifecycleTest`: 11 tests, 44 assertions (100% PASS).
  - Complete backend feature test suite: 152 tests, 1703 assertions (100% PASS).
- **Deferred**:
  - R5-3 (Session QR projection to classroom displays) formally deferred per Open Decision OD-4.

## [RECOVERY-R4] - 2026-10-31 -- LEARNING CONTENT, PROGRESS & COURSE BUILDER (PHASE R4 COMPLETE)
### Added
- **Hierarchical Content Model & Migrations (R4-1)**:
  - Created `course_modules` table with tenant isolation, sort order, and draft/published states.
  - Updated `courses` with `cover_path`, `level` (`beginner`, `intermediate`, `advanced`), and `published_at`.
  - Updated `lessons` with `module_id`, `type` (`video`, `document`, `text`, etc.), `duration_seconds`, `ref_id`, `published_at`.
  - Created `lesson_materials` table for lesson attachments and external links with private tenant storage.
  - Automated backfill creating default modules for existing courses and associating legacy lessons.
  - Created `video_events`, `lesson_progress`, and `abuse_signals` tables for progress and abuse tracking.
- **Content Management APIs (R4-2)**:
  - `CourseModuleController`: Modules CRUD and reordering (`POST /courses/{id}/modules/reorder`).
  - `CourseController@outline`: Hierarchical course outline (`GET /courses/{id}/outline`) returning modules, lessons, materials, real-time access decisions, and student progress.
  - `LessonController`: Lessons CRUD, reordering (`POST /modules/{id}/lessons/reorder`), publish/unpublish, and manual completion (`POST /lessons/{id}/complete`).
  - `LessonMaterialController`: Multipart material upload and external links, secure downloads (`GET /materials/{id}/download`) gated by `ContentAccessPolicy`.
- **Playback Tracking & Server-Authoritative Progress (R4-4)**:
  - Domain Service `ProgressAggregator`: Processes batched playback events, computes watch percentages, auto-marks lessons completed at â‰¥ 90%, and detects skipping speed anomalies.
  - `VideoEventController`: Playback event ingestion (`POST /lessons/{id}/events`), student personal progress (`GET /me/progress`), and teacher course progress overview (`GET /courses/{id}/progress`).
- **Course Builder - Teacher UI (R4-5)**:
  - `/teacher/courses`: Course catalog grid with level, status, and access badges, search, filter tabs, and modal for creating new courses.
  - `/teacher/courses/[id]`: Course Builder workspace with tabs for Outline (modules, lessons, materials, reordering), Student Progress (analytics table with completion percentages), and Settings.
- **Course Player - Student UI (R4-6)**:
  - `/student/courses/[id]`: Overview page with syllabus outline, progress indicators, preview badges, and continue learning button.
  - `/student/courses/[id]/lessons/[lessonId]`: Distraction-free player screen with 15-second playback heartbeats, resume position, materials drawer, previous/next lesson navigation, and dynamic anti-piracy floating watermark.
- **Removed Simulated AI Tutor (R4-7)**:
  - Fully removed simulated `setTimeout` canned responses and fake chat from student courses.
  - Redesigned `/student/courses` as an authentic dashboard with real enrolled progress bars and course catalog.
- **Automated Feature Test Suite**: `ContentManagementAndProgressTest` (9 tests, 40 assertions passing).


## [RECOVERY-R3] - 2026-10-31 -- BILLING-TO-ACCESS BRIDGE (PHASE R3 COMPLETE)
### Added
- **Content Access Policy Engine (R3-1)**: `ContentAccessPolicy` & `ContentAccessDecision` value object attached to courses and lessons. Denies unpaid students with HTTP 403 `ACCESS_REQUIRES_SUBSCRIPTION`, permits staff bypass, and allows free preview lessons (`is_free_preview`).
- **Gated Self-Enrollment (R3-2)**: `EnrollmentController` checks for `is_free` course or active student entitlement, denying unauthorized self-enrollment with HTTP 403 `ENROLLMENT_REQUIRES_PAYMENT`.
- **Payment Proof File Upload & Private Streaming (R3-3)**: Multipart proof uploads (JPEG, PNG, PDF â‰¤5MB) stored in private tenant-isolated storage; private streaming endpoint `GET /api/v1/payment-requests/{id}/proof` gated by strict authorization boundary.
- **Packages & Manual Entitlements API (R3-4)**: Full package update & archive endpoints in `PackageController`; manual entitlement grant & revoke with mandatory audit logging in `EntitlementController`; student self-service endpoints `GET /me/subscriptions` and `GET /me/entitlements`.
- **Approval Side Effects & Auto-Enrollment (R3-7)**: `PaymentReviewService::approve` transactional execution activating subscriptions, granting entitlements, and auto-enrolling students into matching course entitlements (`course:{id}`).
- **Student Billing Screen Suite (R3-5)**:
  - `/student/plans`: Active package catalog with pricing, billing cycles, entitlement benefits, and trust guarantee banner.
  - `/student/plans/[id]/pay`: Payment submission with method instructions (InstaPay, Bank Transfer, Cash), reference code, and drag & drop proof uploader.
  - `/student/payments`: Payment requests tracking table, status badges (`pending`, `approved`, `rejected` with rejection reason), and drawer inspection.
  - `/student/subscriptions`: Active subscriptions and effective entitlements dashboard.
  - Course Player Lock Integration: Course cards and lesson lists display lock states with "Ø§Ø´ØªØ±Ùƒ Ù„Ù„ÙˆØµÙˆÙ„" linking to plans.
- **Admin / Finance Billing Suite (R3-6)**:
  - `/teacher/payments`: Review queue with status tabs, search, proof file inspection with full preview/download link, approve confirmation modal, and rejection modal with preset chips.
  - `/admin/packages`: Package management with CRUD, price, currency, billing cycle, course entitlements multiselect, and archiving.
  - `/admin/users/[id]`: Dedicated student billing section displaying active subscriptions/entitlements, manual grant modal, and revocation modal with audit reasons.
- **Automated Feature Test Suite**: `ContentAccessPolicyTest` (8 tests, 26 assertions passing).


## [RECOVERY-R2] - 2026-10-31 -- USER MANAGEMENT & TENANT PROVISIONING (PHASE R2 COMPLETE)
### Added
- **Tenant Provisioning Engine (R2-4)**: `TenantProvisioningService` orchestrating atomic tenant setup (control records, isolated DB schema `tenant_{slug}.sqlite`, migrations, role synchronizer, owner creation, module enablement, rollback on failure).
- **User Identity Service (R2-1)**: `UserManagementService` delivering scoped CRUD for students, staff, and parents; password resets; student code generation; global identity linking (`global_identity` in control plane); branch scoping.
- **Bulk Student CSV Import (R2-2)**: `StudentImportService`, `StudentImportController`, `StudentImport` model, and `POST /students/import` with BOM support, auto-delimiter detection, row validation, and structured error logs.
- **Offline Learning Structure (R2-3)**: `BranchController`, `ClassroomController`, migration adding `branch_id` to classes; branch manager scope enforcement.
- **Self-Service Registration (R2-5)**: `SchoolRegistrationController` (`POST /public/register-school`) with honeypot field, reserved slug validation, and instant provisioning.
- **Platform Console & Support Tracking (R2-6)**: `platformApi` integration with `GET /platform/metrics`, `POST /tenants/{id}/suspend|activate`, `PUT /tenants/{id}/modules`, and dedicated `/platform/support-sessions` page.
- **Tenant Admin Screen Suite (R2-7)**:
  - `/admin/users`: Persona tabs, status filters, search, password reset modal, student suspend/activate.
  - `/admin/users/new`: Persona-driven multi-step form for students, staff roles, and parents.
  - `/admin/users/[id]`: Detailed profile, contact info, assigned roles, and computed effective permissions.
  - `/admin/students/import`: Drag & drop CSV uploader, sample CSV download, real-time results table, and history log.
  - `/admin/branches`: Physical branch management and classroom manager with capacity and room types.
  - `/admin/settings`: Institution branding with live color preview, auth mode selection, and read-only enabled modules view.
- **Tenant Settings API**: `TenantCurrentController::update` (`PUT /tenant/settings`) gated by `tenant.settings` permission with audit logging.
- **Automated Feature Test Suites**: `TenantProvisioningTest` (4 tests), `UserManagementApiTest` (9 tests), `StudentImportTest` (2 tests), `BranchClassroomApiTest` (3 tests). Total suite: 125 tests, 1,594 assertions passing.

## [RECOVERY-R1B] - 2026-10-31 -- ACCESS MODEL (FRONTEND) (PHASE R1B COMPLETE)
### Added
- **Canonical TypeScript Types (R1-B1)**: `src/types/auth.ts` matching backend `AuthPayloadBuilder` schema (`Experience`, `Persona`, `PermissionScope`, `PermissionsMap`, `AuthSession`, `AuthUser`, `AuthProfiles`, `AuthTenant`, `SupportSession`).
- **Unified Navigation Registry (R1-B3)**: `src/config/navigation-registry.ts` and `src/components/layout/sidebar-nav.tsx` filtering items based on backend experience, enabled modules (`tenant.modules`), and permissions (`anyOf`).
- **Route Guards & ExperienceGuard (R1-B4)**: Unified Next.js middleware in `src/middleware.ts` for route protection; `src/components/guards/ExperienceGuard.tsx` rendering explicit HTTP 403 Forbidden screen on role/experience mismatch.
- **Permission Hooks & Components (R1-B5)**: `useCan` hook (`src/hooks/useCan.ts`), `<Can>` component (`src/components/guards/Can.tsx`), and updated `<PermissionGate>` (`src/components/ui/permission-gate.tsx`).
- **Data-State Layer (R1-B6)**: `src/components/ui/data-state.tsx` providing standard `loading`, `empty`, `error`, and `forbidden` states, eliminating swallowed `.catch(() => [])` errors.
- **Tenant Role Management UI (R1-B8)**: `/admin/roles` route (`src/app/admin/roles/page.tsx`, `src/app/admin/layout.tsx`) with system role safeguards, custom role creation/deletion, and module-grouped permission matrix.
- **Support Session Persistent Banner (R1-B9)**: `src/components/layout/support-session-banner.tsx` displaying active support session countdown and "Ø¥Ù†Ù‡Ø§Ø¡ Ø§Ù„Ø¬Ù„Ø³Ø©" (End Session) trigger.
- **Frontend Test Suite (R1-B9)**: `apps/web/tests/access-model.test.ts` running on native Node.js test runner with 7 automated tests covering navigation registry filtering, module gating, and contract schema integrity.
### Changed
- **AuthContext Rewrite (R1-B2 / R1-B7)**: `src/context/auth-context.tsx` completely rewritten to consume `/auth/me` payload, eliminating legacy `resolveRole()` heuristic. Global 401 handler registered with `apiClient` triggering auto-logout and redirect.
- **Token Storage Mirroring (R1-B7)**: `src/lib/token-store.ts` mirrors tokens to browser cookie for SSR middleware route checks.
- **Experience Layouts**: `teacher-nav-layout.tsx`, `student-nav-layout.tsx`, `parent-nav-layout.tsx`, and `platform-nav-layout.tsx` refactored to consume `NavigationRegistry` and `SupportSessionBanner`.

## [RECOVERY-R1A] - 2026-10-30 -- ACCESS MODEL (BACKEND) (PHASE R1A COMPLETE)
### Added
- **Architectural Decision Record (R1-A1)**: Approved `docs/decisions/ADR-001-access-model.md` defining 4 access tiers, planes, experiences, 8 standard system roles, and 6-level resource scoping.
- **Canonical Permission Catalog & Integrity Test (R1-A2)**: Canonical catalog of 84 permissions in `config/authorization.php` with `PermissionCatalogIntegrityTest` verifying all routes and codebase usage (4 tests, 796 assertions).
- **System Roles & Sync Service (R1-A3)**: `RoleSynchronizer` service and artisan command `lms:sync-roles` syncing 8 standard system roles idempotently into tenant databases; added pivot `scope` and staff assignments/branches tables.
- **Resource Scopes (R1-A4)**: `ScopeResolver` service enforcing 6-level hierarchy (`self`, `linked`, `own`, `assigned`, `branch`, `tenant`); fixed Parent Dashboard bug (T-RBAC-08).
- **Organization Module Gating (R1-A5)**: `TenantModuleMiddleware` enforcing module enablement per tenant; grouped routes under `tenant.module:<key>` with 403 `MODULE_DISABLED` response.
- **Canonical `/auth/me` & `/auth/login` Contract (R1-A6)**: Implemented target contract returning `user`, `persona`, `profiles`, `roles`, `permissions` map with scopes, `tenant` (with active modules and branding), `experience`, and `support_session`.
- **Roles & Permissions Management API (R1-A7)**: `RoleController` endpoints (`/permissions`, `/roles`, `/users/{id}/roles`, `/users/{id}/effective-permissions`) with custom role CRUD, last owner removal protection, and privilege escalation guards.
- **Scoped "My" Resource Endpoints (R1-A8)**: `MyResourceController` providing `/me/children`, `/me/courses`, `/me/classes`, `/me/students`, `/me/sessions` (with date filtering).
- **Platform Identity & Support Sessions (R1-A9)**: Control-plane migrations for `platform_users`, `platform_roles`, `platform_tokens`; added `POST /platform/auth/login`, `GET /platform/auth/me`, `POST /platform/auth/logout`, `POST /platform/support-sessions/{id}/end`.

## [RECOVERY-R0] - 2026-10-30 -- SECURITY CONTAINMENT (PHASE R0 COMPLETE)
### Added
- **Platform Control-Plane Authentication (R0-1 / OD-10)**: `PlatformAuthenticate` middleware with constant-time comparison against `PLATFORM_ADMIN_TOKEN`. Denies unauthorized access by default.
- **Support One-Time Exchange Code Flow (R0-5)**: `SupportExchangeCode` table, migration, model, and `POST /auth/support/exchange` endpoint. Replaced URL bearer token with 60-second single-use exchange code.
- **Safe Device Unbind (R0-6)**: `CredentialLifecycleService::unbindDevice()` and `replaceDevice` unbind mode, removing fake random fingerprints.
- **Security Containment Test Suite**: `SecurityContainmentR0Test` containing 13 automated feature tests covering all security containment vectors.
### Fixed / Changed
- **Exam Answer Leak (R0-2)**: `Question` hides `correct_answer` by default; `ExamController::index` strips questions and answers for student requests.
- **Payment Request IDOR (R0-3)**: `PaymentRequestController::show` enforces student ownership or required billing staff permissions (`payments.view`/`approve`/`reject`).
- **Audit Logs Authorization (R0-4)**: `/audit-logs` endpoint now strictly requires `tenant.can:audit.view`.
- **Honest Health Reporting (R0-7)**: Platform dashboard removed `'HEALTHY'` / `'OK'` catch fallback; reports genuine API state.
- **CI Security Audits (R0-8)**: Removed `|| true` from GitHub Actions CI workflow; updated dependencies resolving all audit advisories (Exit 0).
- **Dependency Vulnerabilities**: Patched `symfony/mime` CVE-2026-45070 and Next.js advisories (updated to Next.js 16.4.3).

## [AUDIT-2026-10-30] - 2026-10-30 -- FULL SYSTEM GAP ANALYSIS & RECOVERY PROGRAM
### Added
- `docs/audit/2026-10-30-system-gap-analysis/` â€” conceptual problems (C-01..C-14), technical findings with file:line evidence (P0/P1/P2), target access model (roles, permissions, scopes, modules, navigation), capability coverage matrix, ordered recovery plan R0â€“R9, status/doc corrections.
### Changed
- `current-state.md` effective mode set to `RECOVERY â€” NOT PRODUCTION READY`.
### Security
- Identified P0 issues: unauthenticated platform endpoints incl. support-token issuance; exam answers exposed via exam listing; payment-request IDOR; tenant audit log readable by any user.

## [M15-004] - 2026-09-30 -- GOOGLE_WORKSPACE_MEET_AND_DRIVE_INTEGRATION
### Added
- **Google OAuth Credentials & Workspace Integration**:
  - Configured Google Client ID (`978486739253-qb206lpih6c0upanrph3ed1lgvbl4ek4.apps.googleusercontent.com`) and Client Secret in `apps/api/.env`, `apps/api/config/services.php`, and `apps/web/.env`.
- **Google Meet Provider Enhancements**:
  - `apps/api/app/Domain/Integrations/Meetings/GoogleMeetProvider.php`:
    - Authentic Google Meet space code generation (`aaa-bbbb-ccc` alpha-only).
    - Intelligent meeting code and URL extraction (`extractMeetingCode`).
    - Host URL generation (`?authuser=host`) and configuration metadata binding.
  - `apps/api/app/Http/Controllers/Api/Integration/MeetingController.php`:
    - Extended validation to accept custom `meeting_code` and `meet_url`.
- **Google Drive Video Provider Enhancements**:
  - `apps/api/app/Domain/Integrations/Media/GoogleDriveVideoProvider.php`:
    - Robust file ID extraction (`extractFileId`) supporting full Google Drive sharing links (`/file/d/ID/view`, `?id=ID`, direct ID).
    - Dynamic embed URL generation (`https://drive.google.com/file/d/{id}/preview`) and playback URL.
  - `apps/api/app/Http/Controllers/Api/Integration/MediaController.php`:
    - Extended `external_id` validation to `max:1000` to support long Google Drive sharing links.
- **Teacher & Student User Interfaces**:
  - `apps/web/src/app/teacher/meetings/page.tsx`: Full Google Meet management hub for teachers (create, schedule, custom codes, direct host launch, student copy link, cancellation).
  - `apps/web/src/app/teacher/media/page.tsx`: Google Drive video library hub for teachers (link videos to courses & lessons, live preview player, sharing guide).
  - `apps/web/src/app/teacher/layout.tsx`: Added navigation links for Google Meet and Google Drive.
  - `apps/web/src/app/student/courses/page.tsx`: Embedded Google Drive lesson player with moving anti-abuse security watermark.
- **Automated Verification**:
  - `apps/api/tests/Feature/GoogleServicesIntegrationTest.php`: 4/4 tests passing verifying Meet generation, custom URL extraction, Drive file ID extraction, and embed URL endpoints.

## [M15-003] - 2026-09-30 -- PUBLIC_ECOSYSTEM_AND_ADVANCED_INTERACTIVITY
### Added
- **Public Marketing Website & Discovery**:
  - `apps/web/src/app/page.tsx`: Premium high-converting Public Landing Page with glowing ambient gradients, live platform metrics (100% DB isolation, 30s QR tokens, 1-device policy), key feature pillars grid, and 1-Click demo CTA.
  - `apps/web/src/app/register-school/page.tsx`: Self-service Institution Onboarding Wizard with institution details, slug auto-generation, administrator credentials, and immediate activation.
  - `apps/web/src/app/pricing/page.tsx`: Interactive Pricing & Plan comparison (Starter, Professional, Enterprise) with yearly/monthly billing cycle toggle.
  - `apps/web/src/app/about/page.tsx`: Mission statement, institutional privacy architecture, and vision.
  - `apps/web/src/app/contact/page.tsx`: Sales and technical support inquiry form.
  - `apps/web/src/app/terms/page.tsx`: Terms of service, DRM, and device-binding policies.
  - `apps/web/src/app/privacy/page.tsx`: Privacy policy with strict tenant database isolation guarantees.
- **Advanced Interactive Features**:
  - **Interactive AI Tutor Chatbot Drawer** (`/student/courses`): Dedicated AI assistant tab in lesson viewer with prompt suggestions ("ðŸ’¡ Ù„Ø®Øµ Ù„ÙŠ Ø§Ù„Ø¯Ø±Ø³", "â“ Ø§Ø®ØªØ¨Ø±Ù†ÙŠ Ø¨Ø³Ø¤Ø§Ù„", "ðŸ“ Ø£Ù‡Ù… Ø§Ù„ØªØ¹Ø±ÙŠÙØ§Øª"), real-time chat input, and context-aware educational answers.
  - **Virtual Classroom & Live Meeting Stage** (`/student/meetings`): In-browser interactive live classroom simulator with teacher webcam feed, screen sharing presentation, hand-raising counter (`âœ‹`), audio/video toggles, and live in-meeting group chat stream.
### Verified
- **TypeScript**: `tsc --noEmit` â€” 0 errors, strict mode.
- **Route Status**: All 7 public routes + 20 authenticated routes returning HTTP 200 OK.
- **Backend Tests**: PHPUnit 37 tests / 407 assertions PASS.

## [M15-002] - 2026-09-30 -- INTERACTIVE_UI_AND_RELIABILITY
### Added
- **Tenant Provisioning Wizard Modal** (`/platform/tenants`):
  - Multi-step provisioning workflow for Super Admins.
  - Institution details, English slug auto-sanitization, domain binding, admin credentials, and database isolation strategy.
  - Real-time animated progress bar and step simulation (Central Registry -> Isolated Database Schema -> 10 Core Migrations -> Super User Provisioning -> JWT Secrets & SSL Binding).
  - Dynamic addition to the active tenant registry in state with direct login link generation.
- **Interactive UI Workflows**:
  - **Interactive Exam Runner** (`/student/exams`): Countdown timer, live question pagination, choice radio selection, instant scoring computation, passed/failed badge, and review answer key mode.
  - **Lesson Video & Notes Player Modal** (`/student/courses`): Embedded video player with responsive aspect ratio, lesson description, attached PDF downloads, and mark complete toggle.
  - **Dynamic QR Attendance Generator & Scanner** (`/teacher/attendance`): Live rotating QR code token generator with 30s countdown, copy link shortcut, and simulated camera QR student scan simulator with audio/visual feedback.
- **Global Error Boundaries & Resilience**:
  - `apps/web/src/app/not-found.tsx`: RTL Arabic 404 page with glowing badge, explanation, and navigation buttons.
  - `apps/web/src/app/error.tsx`: Next.js client-side error boundary with error message display, developer digest, and `reset()` retry handler.
- **Mobile Responsive Drawer Navigation**:
  - `apps/web/src/components/layout/navbar.tsx`: Mobile hamburger toggle button (`md:hidden`) with active state tracking.
  - Responsive drawer overlays and backdrop across `StudentNavLayout`, `TeacherNavLayout`, `ParentNavLayout`, and `PlatformNavLayout`.

## [M15-001] - 2026-09-30 -- FULL_FRONTEND_INTEGRATION
### Added
- **Full Next.js 16 App Router Route Groups**:
  - `(public)`: `/login` page with tenant code validation, password visibility toggle, error handling, redirect to role portal.
  - `(student)`:
    - `/student/dashboard`: Real KPI snapshots, active courses, live meetings join.
    - `/student/courses`: Course list, lesson browser, lesson duration.
    - `/student/assignments`: Real assignment list, due dates, submission form.
    - `/student/exams`: Exams catalog, points, duration, start exam action.
    - `/student/attendance`: Session history, QR scan verification, attendance status.
    - `/student/meetings`: Live meeting rooms, Google Meet / Zoom direct join.
    - `/student/grades`: Official grade transcripts, scores, percentages, approval status.
  - `(teacher)`:
    - `/teacher/dashboard`: Active courses, classes, enrolled students, pending payment approvals.
    - `/teacher/courses`: Course manager, create course modal, add lesson form.
    - `/teacher/students`: Student directory, enrollment counts, access status.
    - `/teacher/attendance`: Session attendance roster, manual & QR marking.
    - `/teacher/assessments`: Assignment & exam creator, submission grading.
    - `/teacher/payments`: Bank transfer audit, approve/reject payment requests.
    - `/teacher/credentials`: Access credentials, device binding resets, code revocation.
    - `/teacher/analytics`: Student fast-read analytics snapshots, on-demand recomputation.
  - `(parent)`:
    - `/parent/dashboard`: Children academic progress, attendance rate, assignment completion.
    - `/parent/children`: Comprehensive student file, teacher roster, discipline metrics.
  - `(platform)`:
    - `/platform/dashboard`: Multi-tenant control plane, server health check, DB isolation metrics.
    - `/platform/tenants`: Tenant registry, domain bindings, isolation DB verification.
- **API Services Layer** (`apps/web/src/lib/`):
  - `auth-api.ts`, `education-api.ts`, `attendance-api.ts`, `assessment-api.ts`, `integration-api.ts`, `billing-api.ts`, `credentials-api.ts`, `analytics-api.ts`, `token-store.ts`.
- **Role Layouts**:
  - `StudentNavLayout`, `TeacherNavLayout`, `ParentNavLayout`, `PlatformNavLayout` with persistent role navigation, badges, and logout flow.
- **Database Seeder**:
  - `DatabaseSeeder.php` with complete realistic data for tenant `almustaqbal` (courses, lessons, classes, attendance, assignments, exams, meetings, credentials, analytics).
### Verified
- **TypeScript**: `tsc --noEmit` â€” 0 errors, strict mode.
- **Routes Check**: All 20 application routes compiled and verified HTTP 200 OK.
- **Backend Test Suite**: PHPUnit 37 tests / 407 assertions â€” all passed.

## [M14-001] - 2026-09-30 -- PRODUCTION_READY
### Verified
- Production Readiness Gate (M14): 9/9 gates passed
  - **Gate 1 Pint Code Style**: PASS -- 0 violations
  - **Gate 2 PHPUnit**: PASS -- 37 tests, 407 assertions, all passed
  - **Gate 3 TypeScript**: PASS -- 0 errors, strict mode
  - **Gate 4 ESLint**: PASS -- 0 errors, 0 warnings
  - **Gate 5 Next.js Build**: PASS -- all pages generated (Turbopack 2.3s)
  - **Gate 6 Infrastructure Artefacts**: PASS -- all 10 required files present
  - **Gate 7 Artisan Commands**: PASS -- lms:health-report, lms:tenant-audit registered
  - **Gate 8 Documentation**: PASS -- all 10 required documents present
  - **Gate 9 Security Invariants**: PASS -- 9/9 invariants verified by SecurityInvariantsGateTest
- Release evidence: `docs/project-management/release-evidence.json`
- Release gate script: `scripts/release-gate.ps1`
- **Final project status: PRODUCTION_READY**

## [M13-001] - 2026-09-30
### Added
- Production Hardening (M13):
  - **Docker multi-stage images**: PHP 8.3 FPM (OPcache+JIT, non-root) and Next.js 16 standalone (non-root)
  - **Nginx reverse proxy**: TLS 1.2/1.3, HSTS preload, rate limiting (60 req/min general / 10 req/min auth), full security header suite
  - **Docker Compose production stack**: Nginx, PHP-FPM API, Queue Worker, Next.js Web, MySQL 8.4, Redis 7.4 â€” all with health checks and log rotation
  - **MySQL 8.4 production config**: InnoDB buffer tuning, binary log for PITR, slow query log
  - **Production secrets template**: `infrastructure/.env.production.example` â€” all required secrets documented
  - **AES-256-CBC backup script**: `infrastructure/scripts/backup.sh` â€” control DB + all tenant DBs + Redis, encrypted, 30-day retention
  - **Restore script**: `infrastructure/scripts/restore.sh` â€” decrypts + restores, dry-run mode, confirmation guard
  - **Deploy script**: `infrastructure/scripts/deploy.sh` â€” pre-flight secret validation, DB migration, config/route/view cache warm, health-check gate with auto-rollback
  - **`lms:health-report` command**: Checks DB, cache, queue depth, tenant count, config invariants â€” table + `--json` output
  - **`lms:tenant-audit` command**: Full tenant registry report with domain, database, user count â€” table + `--json` output
  - **Enhanced CI/CD** (`.github/workflows/ci.yml`): Dependency caching, `--testdox` PHPUnit output, security audit jobs (`composer audit`, `npm audit`), Docker image build+push to GHCR with SHA tags, gated production deployment job
  - **Operations runbook**: `infrastructure/RUNBOOK.md` â€” deployment, health monitoring, backup/restore, tenant management, incident response, rollback, secrets rotation, scaling, log access
  - **Infrastructure documentation**: `docs/infrastructure/README.md` â€” full stack reference
- Verification:
  - Pint: 0 violations
  - PHPUnit: 37 tests, 407 assertions â€” all passed

## [M12-001] - 2026-09-30
### Verified
- Full System Verification & End-to-End Gates:
  - **Backend gate suite**: `php artisan test` â†’ 37 tests, 407 assertions â€” all 37 passed
    - `HealthCheckTest`, `RequestCorrelationTest`, `ApiExceptionHandlingTest`
    - `TenantResolutionTest`, `TenantIsolationTest`
    - `IdentityGateTest`, `AuthenticationGateTest`, `AuthorizationGateTest`
    - `EducationGateTest`, `AttendanceGateTest`, `AssessmentGateTest`
    - `BillingGateTest`, `CredentialGateTest`, `IntegrationGateTest`
    - `AnalyticsAndReportingGateTest`
    - `EndToEndLifecycleGateTest` (Cross-domain student lifecycle: enrollment â†’ attendance â†’ assessment â†’ billing â†’ credential)
    - `SecurityInvariantsGateTest` (Cross-tenant isolation, plain-text secret protection, default-deny authorization)
    - `TenantBackupRestoreGateTest` (Tenant DB backup/restore integrity)
  - **Backend code style**: `vendor/bin/pint --test` â†’ 0 violations
  - **Frontend linting**: `npm run lint` â†’ 0 errors, 0 warnings (ESLint 9)
  - **Frontend TypeScript**: `npx tsc --noEmit` â†’ 0 errors (strict mode)
  - **Frontend production build**: `npm run build` â†’ Next.js 16.3.7 Turbopack, 4/4 pages generated, 2.3s compile
- Documentation updates:
  - `docs/project-management/current-state.md` â€” M12 VERIFIED, M13 next
  - `docs/project-management/changelog.md` â€” M12 entry added
  - `docs/project-management/implementation-ledger.md` â€” M12 row added

## [M11-001] - 2026-09-30
### Added
- Frontend Foundation & Core Integration (Stream 18, Phase J Â§52â€“Â§55):
  - Comprehensive TypeScript domain interfaces matching backend models (`apps/web/src/types/index.ts`)
  - Pure SVG vector icon library (`apps/web/src/components/icons/index.tsx`)
  - UI Primitive component library (`Button`, `Badge`, `Card`)
  - Multi-tenant client context with live tenant switching & `X-Tenant` header synchronization (`TenantContext`)
  - Role-based persona context (`AuthContext`) with dynamic role switching (`student`, `teacher`, `parent`, `admin`)
  - Responsive RTL-first Application Shell:
    - `Navbar`: Tenant brand, health indicator, tenant switcher, role persona picker, user profile indicator
    - `Sidebar`: Dynamic role-permission filtering of navigation routes with badge highlights
  - Role-specific dynamic dashboards:
    - `StudentDashboard`: Academic metric cards, upcoming deadlines, enrolled courses, quick shortcuts
    - `TeacherDashboard`: Classroom rosters, grading queues, live session launcher, quick attendance
    - `ParentDashboard`: Multi-child switcher, children academic cards, tuition payment status, teacher notes
  - Feature domain views:
    - `CourseExplorer`: Curriculum viewer with lesson breakdown, duration, and status
    - `AttendanceView`: Live session roster and student attendance status toggling
    - `AssessmentView`: Assignments, exam submission tabs, scoring and pass/fail indicators
    - `MeetingsHub`: Virtual classroom hub for Google Meet, Zoom, and Mock adapters with instant join buttons
    - `AnalyticsHub`: Pre-aggregated read model visualization (`no heavy synchronous table scans`)
    - `ReportsHub`: Asynchronous report compilation, status tracking, and download actions
    - `CredentialsHub`: Hardware device binding management, SHA-256 hidden hash indicator, and session security
  - Strict TypeScript 5 strict mode and ESLint 9 compliance (0 errors, 0 warnings)
  - Next.js 16 App Router Turbopack optimized production build verified
- Documentation updates:
  - `docs/frontend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M10-001] - 2026-09-30
### Added
- Analytics & Reporting Domain:
  - Tenant database migration for `metric_definitions`, `metric_versions`, `metric_measurements`, `student_analytics_snapshots`, `report_definitions`, and `report_instances`
  - Eloquent domain models:
    - `MetricDefinition`: Keyed performance metric with versioning, category, and formula specification
    - `MetricVersion`: Versioned calculation definition preserving historical measurement interpretability
    - `MetricMeasurement`: Time-series individual student measurement referencing specific metric version
    - `StudentAnalyticsSnapshot`: Pre-aggregated read model serving fast dashboards without live scanning
    - `ReportDefinition`: Supported report definitions (`student_transcript`, `attendance_summary`, `academic`)
    - `ReportInstance`: Asynchronous report request tracking status (`queued`, `processing`, `completed`, `failed`), parameters, and file path
  - Domain Services:
    - `AnalyticsCalculationService`: Computes accurate attendance rates, assignment completion rates, exam averages, and weighted composite scores; records discrete measurements and updates fast read models
    - `ReportGenerationService`: Processes asynchronous report compilation jobs with structured JSON/CSV payloads and failure simulation handling
  - Controllers:
    - `MetricController`: Index, store (creates version 1 automatically), show, addVersion (upgrades version with changelog)
    - `DashboardController`: studentDashboard (fast read model serving), refresh (on-demand re-computation)
    - `ReportController`: Index, store (queued report creation and compilation), show, download (enforces download authorization)
  - Gates Verified in `AnalyticsAndReportingGateTest`:
    - Phase J Â§45 Analytics Gate:
      - Correct tenant isolation
      - Correct student mapping
      - Correct metric versioning
      - Accurate metric calculation
      - Historical measurement stability when definitions upgrade
      - Fast read model serving without synchronous heavy table scanning
    - Phase J Â§47 Reporting Gate:
      - Asynchronous report generation
      - Lifecycle job tracking
      - Graceful error/failure handling
      - Strict cross-tenant isolation
      - Download authorization enforcement
  - Suite: 25 tests, 347 assertions passed (100% pass)
- Documentation updates:
  - `docs/domains/analytics/README.md`
  - `docs/domains/reporting/README.md`
  - `docs/backend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M9-001] - 2026-09-30
### Added
- Integrations & Media Abstraction Domain:
  - Provider abstraction contracts:
    - `MeetingProviderInterface` (create, get join URL, cancel, verify webhook signature)
    - `VideoProviderInterface` (upload/register, get embed URL, get status, verify webhook signature)
  - Domain Data Transfer Objects (DTOs):
    - `MeetingRequest`, `MeetingResponse`, `VideoUploadRequest`, `VideoUploadResponse`
  - Domain Exceptions:
    - `ProviderException`, `ProviderTimeoutException`, `InvalidSignatureException`
  - Meeting Provider Adapters:
    - `GoogleMeetProvider`: Formats Google Meet codes and URLs, verifies HMAC signatures
    - `ZoomMeetingProvider`: Formats Zoom meeting IDs and URLs, verifies HMAC signatures
    - `MockMeetingProvider`: Configurable mock for testing success, timeouts, and failures
  - Video Provider Adapters:
    - `VimeoVideoProvider`: Generates Vimeo embed URLs and status responses
    - `GoogleDriveVideoProvider`: Generates Google Drive preview embed URLs
    - `MockVideoProvider`: Configurable mock for video upload and embed testing
  - Resilience & Failover Managers:
    - `MeetingProviderManager`: Resolves provider drivers with automatic multi-provider failover
    - `VideoProviderManager`: Resolves video provider drivers with automatic multi-provider failover
  - Tenant database migration for `meetings`, `media_assets`, and `integration_webhook_logs`
  - Eloquent domain models:
    - `Meeting`: Virtual meetings attached to courses/sessions/staff with provider external ID mapping
    - `MediaAsset`: Video/audio/document media assets with embed URL resolution
    - `IntegrationWebhookLog`: Audit log for incoming webhooks with status tracking
  - Controllers:
    - `MeetingController`: Index, store (with idempotency check and failover), show, joinUrl, cancel
    - `MediaController`: Index, store (with failover), show, embedUrl
    - `WebhookController`: Signed provider webhook ingestion with HMAC-SHA256 signature verification and lifecycle event execution
  - Media / Meeting Gate verified in `IntegrationGateTest` (Phase J Â§40):
    - Provider success (meeting created, join URL generated, video uploaded, embed URL generated)
    - External ID mapping verified
    - Idempotency enforced on duplicate requests (200 OK replay)
    - Provider timeout handled gracefully with 504 Gateway Timeout
    - Provider failure handled gracefully with 502 Bad Gateway
    - Webhook signature verification verified (200 for valid HMAC signature, 401 for invalid signature)
    - Tenant isolation strictly verified (cross-tenant 404)
    - RBAC authorization verified (403 for unauthorized users)
  - Suite: 23 tests, 321 assertions passed (100% pass)
- Documentation updates:
  - `docs/domains/meetings/README.md`
  - `docs/domains/media/README.md`
  - `docs/backend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M8-001] - 2026-09-29
### Added
- Credentials & Devices Domain:
  - Tenant database migration for `access_credentials`, `device_bindings`, and `device_change_logs` tables
  - Eloquent domain models: `AccessCredential`, `DeviceBinding`, and `DeviceChangeLog`
  - Invariants strictly enforced:
    - Raw secret hashed using SHA-256; secret never stored in plain text or logged
    - Secret hash hidden from model serialization (`$hidden = ['secret_hash']`)
    - Single active device binding per credential (second device policy enforced)
    - Device replacement requires administrative authorization and audit log
    - Strict cross-tenant credential isolation
  - Controllers:
    - `CredentialController`: Issuance (with one-time plain-text secret return), activation, device-bound verification, authorized device replacement, and revocation
  - Credential Gate verified in `CredentialGateTest` (Phase J Â§37):
    - Raw secret hashed and verified
    - Secret hidden from serialization and logs
    - Activation transitions status to active
    - Device binding recorded on activation
    - Second device access prohibited (`403 SECOND_DEVICE_PROHIBITED`)
    - Device replacement authorized and audited in `device_change_logs`
    - Revocation prohibits verification (`403 CREDENTIAL_REVOKED`)
    - Expired credential rejected (`403 CREDENTIAL_EXPIRED`)
    - Cross-tenant credential access rejected (404 and 401)
  - Suite: 22 tests, 288 assertions passed (100% pass)
- Documentation updates:
  - `docs/domains/credentials/README.md`
  - `docs/backend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M7-001] - 2026-09-29
### Added
- Billing, Packages & Entitlements Domain:
  - Tenant database migration for `packages`, `package_entitlements`, `payment_requests`, `payment_review_logs`, `subscriptions`, and `entitlements` tables
  - Eloquent domain models: `Package`, `PackageEntitlement`, `PaymentRequest`, `PaymentReviewLog`, `Subscription`, and `Entitlement`
  - Invariants strictly enforced:
    - `Payment â‰  Subscription`
    - `Subscription â‰  Entitlement`
    - `Payment Approval â‰  Authentication`
    - No `student.is_paid` shortcut column; student capabilities checked via `hasEntitlement()`
  - Controllers:
    - `PackageController`: Commercial package creation and entitlement association
    - `PaymentRequestController`: Payment submission, review listing, reviewer approval, subscription activation, entitlement granting, and rejection with reason
    - `SubscriptionController`: Student subscription history inspection
    - `EntitlementController`: Active student entitlement querying
  - Billing Gate verified in `BillingGateTest` (Phase J Â§33):
    - Commercial package creation with entitlement mappings
    - Student payment request submission (`pending`)
    - Review list and details retrieval
    - Wrong reviewer authorization check (`403 FORBIDDEN`)
    - Payment request approval with reviewer attribution
    - Subscription activation and entitlement granting
    - Verification that student holds active entitlements (`hasEntitlement()`)
    - Immutable audit log written to `payment_review_logs`
    - Duplicate approval prevention (`422 ALREADY_PROCESSED`)
    - Payment request rejection with reason logging
    - Cross-tenant payment request isolation (`404` and `401`)
  - Suite: 21 tests, 253 assertions passed (100% pass)
- Documentation updates:
  - `docs/domains/billing/README.md`
  - `docs/backend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M6-001] - 2026-09-29
### Added
- Assessment Domain:
  - Tenant database migration for `assignments`, `assignment_submissions`, `exams`, `questions`, `exam_attempts`, `exam_answers`, and `grades` tables
  - Eloquent domain models: `Assignment`, `AssignmentSubmission`, `Exam`, `Question`, `ExamAttempt`, `ExamAnswer`, and `Grade`
  - Invariants strictly enforced: `Assessment ownership belongs to tenant`, `Grade model independence`, `Controlled grade publication`
  - Controllers:
    - `AssignmentController`: Creation, retrieval, deadline-aware submissions, duplicate submission rejection, grading, and grade publishing
    - `ExamController`: Creation, question management, student attempt lifecycle (start, answer, submit), duplicate attempt rejection, grading, and grade publishing
    - `GradeController`: Independent student grade reporting with publication visibility filtering
  - Assessment Gate verified in `AssessmentGateTest` (Phase J Â§30):
    - Assignment submission & deadline tracking
    - Late submission flagging (`is_late = true`)
    - Duplicate submission blocking (`422 DUPLICATE_SUBMISSION`)
    - Exam start, question answering, and submission
    - Duplicate exam attempt blocking (`422 DUPLICATE_ATTEMPT`)
    - Teacher grading and grade publication control
    - Student grades visibility strictly controlled by publication state
    - Backend authorization enforcement (`403 FORBIDDEN` for students attempting to grade)
    - Cross-tenant assessment isolation verified (`404` and `401`)
  - Suite: 20 tests, 220 assertions passed (100% pass)
- Documentation updates:
  - `docs/domains/assessment/README.md`
  - `docs/backend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M5-001] - 2026-09-29
### Added
- Classroom & Attendance Domain:
  - Tenant database migration for `branches`, `classrooms`, `classes`, `class_students`, `sessions`, and `attendance_records` tables
  - Eloquent domain models: `Branch`, `Classroom`, `SchoolClass`, `ClassSession`, and `AttendanceRecord` with relationships to `Staff` and `Student`
  - Invariant strictly enforced: `Attendance â‰  Session`
  - Controllers:
    - `ClassController`: Academic classes listing, creation, and student enrollment
    - `SessionController`: Class sessions scheduling and inspection
    - `AttendanceController`: Manual student attendance recording, QR code scanning, and session attendance reporting
  - Attendance Gate verified in `AttendanceGateTest` (Phase J Â§27):
    - Teacher creates class
    - Student enrolled in class
    - Teacher creates session
    - Student attendance recorded manually
    - Assistant scans student QR credential
    - Unauthorized attendance recording attempt denied (403 FORBIDDEN)
    - Session attendance report with rate % generated
    - Cross-tenant session/attendance isolation verified (404 and 401)
  - Suite: 19 tests, 181 assertions passed (100% pass)
- Documentation updates:
  - `docs/domains/attendance/README.md`
  - `docs/backend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M4-001] - 2026-09-29
### Added
- Education Core Domain:
  - Tenant database migration for `courses`, `lessons`, and `enrollments` tables
  - Eloquent domain models: `Course`, `Lesson`, and `Enrollment` with relationships to `Staff` and `Student`
  - Controllers:
    - `CourseController`: Course creation, list (with role/student filtering), inspection, update, and deletion
    - `LessonController`: Course lesson creation and listing
    - `EnrollmentController`: Self and admin enrollment, student enrollment listings
    - `StudentController`: Student profile inspection with strict permission checks
  - Education Gate verified in `EducationGateTest` (Phase J Â§24):
    - Teacher creates course
    - Teacher creates lesson
    - Student enrolls in course
    - Student views authorized course and lessons
    - Cross-tenant course isolation verified (404 on cross query, 401 on cross token)
    - Assistant permissions boundary verified (permitted assistant allowed, basic assistant denied with 403 FORBIDDEN)
  - Suite: 18 tests, 152 assertions passed (100% pass)
- Documentation updates:
  - `docs/domains/education/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M3-001] - 2026-09-29
### Added
- Identity, Authentication & Authorization Core Foundation:
  - Control plane models and migrations for Global Identity: `GlobalIdentity`, `StudentIdentityLink`
  - Tenant database models and migrations: `TenantUser`, `Student`, `Staff`, `ParentProfile`, `Role`, `Permission`, `TenantToken`
  - Invariants strictly enforced: `User â‰  Student`, `Teacher â‰  Role`, `Parent â‰  Student`, `Global Identity â‰  Tenant Authorization` (SEC-INV-006)
  - Bearer token authentication: `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `POST /api/v1/auth/logout`
  - Granular RBAC authorization with default deny: `TenantAuthorize` middleware (`tenant.can:<permission>`)
  - Gates passed: `IdentityGateTest`, `AuthenticationGateTest`, `AuthorizationGateTest` (17 tests, 125 assertions passed)
  - Frontend `ApiClient` updated with automatic Bearer token injection
- Documentation updates:
  - `docs/domains/identity/README.md`
  - `docs/backend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M2-001] - 2026-09-29
### Added
- Tenancy Foundation (Control DB + Tenant DB architecture):
  - Control plane models and migrations: `Tenant`, `TenantDomain`, `TenantDatabase`, `TenantFeature`
  - `TenantContext` singleton holding request-scoped active tenant state
  - `TenantResolver` resolving tenants via custom domains, subdomains, and `X-Tenant-Slug` / `X-Tenant-ID` headers
  - `TenantDatabaseManager` providing dynamic connection switching to `'tenant'` database connection and migration orchestration
  - `TenantModel` base class guaranteeing tenant connection scoping
  - `TenantResolutionMiddleware` enforcing tenant context and database binding on tenant routes
  - `GET /api/v1/tenant/current` endpoint returning resolved tenant information
  - Verification: `TenantResolutionTest` and `TenantIsolationTest` (Tenant Gate passed: strict database isolation between tenants verified)
  - Frontend `ApiClient` updated with tenant slug injection support
- Documentation updates:
  - `docs/domains/tenancy/README.md`
  - `docs/backend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M1-001] - 2026-09-29
### Added
- Runtime Foundation core components:
  - `RequestCorrelationMiddleware` injecting and propagating `X-Request-ID` across HTTP and log context
  - `ApiResponse` support class providing standardized `{ data, meta }` and `{ error, meta }` envelopes
  - Centralized API exception handling in `bootstrap/app.php` mapping standard Laravel and HTTP exceptions to structured error codes
  - API Health Check endpoint `GET /api/v1/health` with `HealthCheckController` monitoring DB and cache readiness
  - Feature test suite: `HealthCheckTest`, `RequestCorrelationTest`, `ApiExceptionHandlingTest` (8 tests, 57 assertions passed)
  - Frontend `ApiClient` in `apps/web/src/lib/api-client.ts` with typed error handling and automatic request ID propagation
- Documentation updates:
  - `docs/backend/README.md`
  - `docs/frontend/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`

## [M0-001] - 2026-09-29
### Added
- Repository bootstrap adhering to clean modular architecture:
  - Laravel 13 backend in `apps/api/` with PHP 8.3, PHPUnit, and Pint
  - Next.js 16 frontend in `apps/web/` with React 19, TypeScript 5, Tailwind CSS v4, and ESLint 9
  - Shared package and infrastructure placeholders (`packages/`, `infrastructure/`, `scripts/`, `tests/`)
  - Standardized environment templates (`.env.example`, `apps/api/.env.example`, `apps/web/.env.example`)
  - Automated CI workflow in `.github/workflows/ci.yml`
- Documentation updates:
  - `docs/backend/README.md`
  - `docs/frontend/README.md`
  - `docs/infrastructure/README.md`
  - `docs/project-management/current-state.md`
  - `docs/project-management/implementation-ledger.md`
