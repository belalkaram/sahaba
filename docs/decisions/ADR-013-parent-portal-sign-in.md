# ADR-013 — Separate parent portal, signed in by the parent's and a child's number

**Status:** Accepted (owner, 2026-12-23)
**Date:** 2026-12-23
**Related:** OD-56, OD-33 (parent link), G-7 (`parents` module), FR-PARENT-001..005, ADR-012

## Context
A parent account is normally created together with the student: a random password nobody sees, a mobile and no email.
Such a parent could sign in at `/login` only after the academy reset the password by hand; "forgot password" needs an email.

## Decision
- A separate page, `/parent-login?tenant=<slug>`, and `POST /auth/parent/login {parent_phone, child_identifier}`.
- `child_identifier` is the child's mobile **or** student code, because a student's mobile is optional.
- Any linked child opens the portal; the parent then sees all their children in that academy (existing `linked` scope).
- **No password and no one-time code. The owner chose this knowingly**, after a WhatsApp code was recommended.
- Only accounts that are purely parents may use it: a user who is also staff or a student, or holds any other role, is
  refused and keeps using `/login`. Otherwise two phone numbers would open staff permissions.
- One answer (`401 INVALID_CREDENTIALS`) for every mismatch, so it does not tell which numbers are registered.
- The number of tries is limited per parent number, per child identifier and per IP (`parent-portal` limiter).
- Every sign-in writes `parent.portal_login` to the audit log. The session is an ordinary 24-hour tenant token.
- The `parents` module gate applies (`403 MODULE_DISABLED`). `auth_mode` does not: it chooses between password and code.
- Password sign-in at `/login` keeps working for parents who have a password.

## Alternatives considered
- One-time code over WhatsApp — recommended, refused by the owner. It can be added later as a second step of the same page.
- Sending a set-password link when the account is created — still a password to remember; not chosen.

## Consequences
- **Accepted risk:** the two numbers are not secrets. Anyone who knows both (a classmate, a relative, academy staff) can
  read that family's attendance, grades and payments. The limits stop guessing, not someone who already knows the numbers.
- No migration. No change to stored data.
- Tests: `ParentPortalLoginTest`.

## Implementation tasks
PARENT-PORTAL-1 in `prompts/recovery/03-PROGRESS-TRACKER.md`.
