# Git Workflow — Branches and Pull Requests

The platform is live. **Every push to `main` deploys to production** (`.github/workflows/deploy.yml` → api.sahabaplatform.com and the web app). So nobody works on `main` directly.

## Branches

| Branch | Owner | Purpose |
|---|---|---|
| `main` | shared | Production. Changes reach it **only through a reviewed Pull Request**. |
| `belal` | Belal | Belal's working branch (Belal's AI sessions work here too). |
| `abdallah` | Abdallah | Abdallah's working branch (create it the same way). |

A short-lived branch off your own branch (for example `belal/payment-settings`) is fine for a large or risky change; merge it back into your branch, or open its PR to `main` directly.

## Daily loop

```bash
# 1. Start of the day: bring your branch up to date with main
git checkout belal
git pull origin main          # merge the latest main into your branch

# 2. Work, commit, push to YOUR branch (never to main)
git add <files>
git commit -m "feat(web): ..."
git push origin belal

# 3. When a piece of work is ready for production
#    open a Pull Request: belal -> main  (GitHub web, or:)
gh pr create --base main --head belal --title "..." --body "..."

# 4. The partner reviews; CI (.github/workflows/ci.yml) must pass on the PR.
#    Merge the PR on GitHub. That merge deploys.

# 5. Everyone syncs after a merge
git checkout belal && git pull origin main
```

The partner does the same on `abdallah`. After either PR is merged, the other runs `git pull origin main` on their own branch to pick it up.

## Rules

1. **Never push directly to `main`.** Never force-push `main`.
2. Pull `main` into your branch **before** opening a PR, and fix conflicts on your branch, not on `main`.
3. One PR = one topic you can describe in one line. Keep PRs small enough to review.
4. CI must be green before merging. Do not merge your own PR without the partner's review unless it is an urgent production fix, and say so in the PR.
5. A PR that changes behaviour updates its docs and `docs/project-management/changelog.md` in the same PR (AGENTS.md §8).
6. Database migrations: say so in the PR title (`[migration]`), because merging runs them in production.
7. Never commit secrets (`.env`, keys, tokens). Local scratch folders (`.tmp/`, `exports/`, `screenshots/`, `.claude/`) are not committed.

## Recommended GitHub settings (repository owner)

Settings → Branches → add a rule for `main`:
- Require a pull request before merging (1 approval).
- Require status checks to pass (the CI jobs).
- Block force pushes and deletions.

This makes rule 1 enforced by GitHub, not only by convention.

## For AI agents

- Work on the branch of the person you are working for (`belal` for Belal). Check with `git branch --show-current` before committing.
- Commit and push only to that branch. Do not push to `main`, merge into `main`, or open/merge a PR unless that person asks in that session.
- "Merge into main" from the user means: pull `main` into the branch, push, open a PR to `main`, and merge it only when asked to.
