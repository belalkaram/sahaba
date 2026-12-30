# AGENTS.md — Global AI Operating Rules

## 1. Source of Truth

Read:

1. `docs/master/MASTER-SPECIFICATION.md`
2. The relevant specialized documentation
3. The relevant ADRs
4. The current project status
5. The current task

Approved documentation is authoritative.

## 2. Before Coding

- Identify the domain owner.
- Identify dependencies.
- Identify tenant scope.
- Identify authentication and authorization requirements.
- Identify API/UI contracts.
- Inspect existing code before creating new files.
- Do not invent undocumented business rules.

## 3. During Coding

- Preserve the approved architecture.
- Keep domain boundaries explicit.
- Keep controllers/pages thin.
- Avoid God Classes, God Components, and giant files.
- Do not trust client-supplied tenant IDs.
- Never bypass backend authorization.
- Keep provider SDKs behind adapters/interfaces.
- Keep Payment, Subscription, Entitlement, Credential, Authentication, and Authorization separate.
- Avoid unnecessary abstractions.
- Do not make unrelated refactors.

### Arabic text: always in both dialects

Every Arabic text a person can see (page, button, message, API error, mail, notification) is written twice, in the same change:

1. **Saudi** in the source code. It is the key.
2. **Egyptian** in the catalog. Never write Egyptian in the source.

This applies to new text and to every edit of old text, because an edited text is a new key. In `apps/web`:

- `node scripts/dialect/extract.mjs missing` lists the texts that have no reviewed Egyptian wording.
- `node scripts/dialect/extract.mjs add <file.json>` adds them: `{"Saudi text": "Egyptian text"}`, or `null` when both dialects say it the same way.

A task is not done until `missing` reports 0. `npm run lint:design` fails otherwise. Something that differs by country (currency, a transfer number) follows the visitor's country as well. See ADR-015.

## 4. After Coding

- Run the required tests.
- Report what actually ran.
- Update relevant documentation.
- Update project status.
- Update the changelog when appropriate.
- Record known limitations.
- Record Open Decisions.
- Create an ADR when architecture changes.

## 5. Verification

`IMPLEMENTED` means code exists.

`VERIFIED` means required verification passed.

`PRODUCTION_READY` means implementation + verification + security + documentation + observability + release requirements are satisfied.

Never claim a stronger status without evidence.

## 6. Architecture Change Rule

If implementation conflicts with an approved decision:

Problem -> ADR -> Impact Analysis -> Decision -> Documentation Update -> Implementation.

Do not silently redesign the architecture.

## 7. Security Invariants

- No unauthorized cross-tenant access.
- Frontend authorization is not the security boundary.
- Global identity does not imply cross-tenant authorization.
- Credential is not a permanent session.
- Payment is not entitlement.
- Subscription is not authentication.
- Support access is temporary and auditable.
- Secrets never enter logs.
- Failures default to deny.
- Tenant context must exist before tenant data access.

## 8. Documentation Rule

Documentation is part of implementation.

A meaningful code change must produce the corresponding documentation/status change.

## 9. Task Scope

Implement only the current task and its necessary dependencies.

If the task cannot be safely completed without an unresolved architectural decision, stop that change, document the issue, and create an ADR proposal.

## 10. Git Workflow

`main` is production: every push to it deploys. Follow `docs/project-management/git-workflow.md`.

- Work and commit only on the current person's own branch (`belal`, `abdallah`). Check `git branch --show-current` first.
- Never push to `main` directly. Changes reach `main` only through a Pull Request, opened or merged only when the user asks.
