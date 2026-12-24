# ADR Directory

Create `ADR-XXX-*.md` for architectural decisions that change an approved baseline.

Required sections:

- Context
- Problem
- Options
- Decision
- Consequences
- Status
- Date

## Index (REV-15, 2026-12-10)

| Number | File | Status |
|---|---|---|
| ADR-001 | `ADR-001-access-model.md` | Accepted |
| ADR-002a | `ADR-002-postgres-schema-per-tenant-and-provider-portability.md` | Accepted |
| ADR-002b | `ADR-002-tenant-types-profiles-and-services.md` | Accepted |
| ADR-003 | `ADR-003-global-staff-identity.md` | Accepted; built, closed behind `IDENTITY_ENABLED=false` until the OTP gateway exists |
| ADR-004 | `ADR-004-platform-managed-student-payments.md` | Accepted (narrowed by OD-34: academies review their own package payments) |
| ADR-005 | not written | Reserved for P3 / OD-28 (super admin access to student personal data, with audit). Write it before P3 starts. |
| ADR-006 | `ADR-006-academy-capacity-and-platform-billing.md` | Accepted |
| ADR-007 | `ADR-007-tenant-landing-templates-and-theme.md` | Accepted |
| ADR-008 | `ADR-008-tenant-google-connection-and-drive.md` | Accepted |
| ADR-009 | `ADR-009-platform-drive-storage-pool.md` | Accepted |
| ADR-010 | `ADR-010-ui-select-and-date-picker-libraries.md` | Accepted |
| ADR-011 | `ADR-011-postgresql-only.md` | Accepted |
| ADR-012 | `ADR-012-content-creator-tenant-platform-plans-instalments.md` | Accepted |
| ADR-013 | `ADR-013-parent-portal-sign-in.md` | Accepted |
| ADR-014 | `ADR-014-dynamic-access-control.md` | Accepted; implementation in progress (DAC-*) |

Two files carry the number ADR-002. They keep their file names because many reports link to them; cite them as
**ADR-002a** (Postgres schema per tenant) and **ADR-002b** (tenant types). The next new ADR is **ADR-015**.
