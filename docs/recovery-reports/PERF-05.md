# Phase Report — PERF-05 Web bundle: lazy GSAP, static public pages on the server

**Date:** 2026-12-10
**Status:** IMPLEMENTED (PR into `belal`; checks pass, see §3; motion checked by hand, no automated motion test)
**Session scope:** PERF-05 (`docs/audit/2026-12-10-performance/README.md` § PERF-05)

## 1. Tasks

| Task | Finding | Status | Evidence |
|---|---|---|---|
| PERF-05.1 | Unused `gsap/Flip` registered everywhere | IMPLEMENTED | `grep -rn Flip apps/web/src` → only `lib/motion/index.ts` (removed) and an unrelated "Flip camera" comment |
| PERF-05.2 | GSAP in the landing's critical bundle (`landing-sections.tsx`, `trust-strip.tsx`, `Tabs`) | IMPLEMENTED | Landing first-load scripts contain no GSAP chunk after the change (§4) |
| PERF-05.3 | `/about`, `/privacy`, `/terms` are `'use client'` with no hooks | IMPLEMENTED | Server components; text in the server HTML (curl, §3) |
| PERF-05.4 | `/pricing` fetches in `useEffect` | IMPLEMENTED | Server component on `getLandingPricing()`, `revalidate = 300`; build shows `/pricing` with 5m revalidate |
| PERF-05.5 | `landing-sections.tsx` client as a whole | IMPLEMENTED | `RoleFeatures` → `role-features.tsx`, `Faq` → `faq.tsx` (client); `HowItWorks`, `Testimonials`, `FinalCta` stay in `landing-sections.tsx` as server components |

## 2. What changed

Frontend only (`apps/web/src`):

- `lib/motion/lazy.ts` (new) — `loadMotion()` (one shared, retryable dynamic import of `./index`), `loadedMotion()`, `useLazyMotion(setup, { scope, dependencies })` (lazy counterpart of `useGSAP`: runs inside a reverted `gsap.context`, synchronously before paint once GSAP is loaded, otherwise when the chunk arrives), `usePreloadMotion()`. Imports no GSAP code statically.
- `lib/motion/count-up.ts` (new) — `useCountUp` moved out of `hooks.ts` and built on `useLazyMotion` (the span already renders the final value, so a late start shows no wrong number).
- `lib/motion/index.ts` — `Flip` import/registration/export removed; note pointing to `./lazy`.
- `lib/motion/hooks.ts` — `useCountUp` removed (now in `count-up.ts`); `useReveal` unchanged.
- `components/ui/tabs.tsx` — no static GSAP. Until GSAP is loaded the indicator is placed with the same inline `translate(...)`/`width` GSAP writes (no slide); once loaded (preloaded on mount) it slides as before; reduced motion → set without tween, as before.
- `components/ui/kpi-card.tsx`, `features/landing/trust-strip.tsx` — import `useCountUp` from `count-up`.
- `features/landing/landing-motion.tsx` — uses `loadMotion()` instead of its own `import('../../lib/motion')`, so all callers share one request.
- `features/landing/role-features.tsx`, `faq.tsx` (new client islands); `landing-sections.tsx` now server-only (uses `button-styles` instead of the client `button` module); `app/page.tsx` imports updated.
- `app/about|privacy|terms/page.tsx` — `'use client'` removed (no hooks or handlers).
- `app/pricing/page.tsx` — async server component, `getLandingPricing()`, `export const revalidate = 300` (as `app/page.tsx`).

No backend, endpoint or migration changes.

## 3. Commands run (exact) and results

```text
apps/web> npx tsc --noEmit   → exit 0
apps/web> npm run lint       → 0 errors, 191 warnings (all pre-existing; eslint on the touched files: only the existing presence.ts warning)
apps/web> npm run build      → success (before and after)
apps/web> npm test           → 41 tests, 41 pass
apps/web> npx next start -p 3105; curl /, /about, /pricing, /privacy, /terms → all 200; landing HTML contains the RoleFeatures, HowItWorks, Faq and FinalCta headings; /about, /pricing, /privacy, /terms contain their h1. Server stopped afterwards.
```

Build environment note: the worktree links `node_modules` by junction to the main checkout, which Turbopack refuses outside its root. For both builds `turbopack.root` was set locally in `next.config.ts` and reverted before commit (not part of this PR).

## 4. Behavior verified

Turbopack's build output prints no First Load JS column, so first-load JS was measured from the production server: every `/_next/static/**.js` referenced by the route's HTML, summed and gzipped (same script before and after).

| Route | Before (gzip) | After (gzip) | GSAP chunk in first load |
|---|---|---|---|
| `/` | 254.3 KB (12 chunks) | 218.2 KB (11 chunks) | yes (35.4 KB chunk) → no |
| `/login` | 244.4 KB | 236.5 KB | yes → yes (Flip gone; login still animates with GSAP on mount) |
| `/about` | 210.5 KB | 203.4 KB | no → no |
| `/privacy` | 204.4 KB | 203.4 KB | no → no |
| `/terms` | 204.5 KB | 203.4 KB | no → no |
| `/pricing` | 207.7 KB | 203.4 KB | no → no |

Manual browser check on the production build (`/`): the landing motion still runs (`window.__sahabaMotion` true ~0.9 s after load on a warm load); switching the role tab slides the indicator to the active tab and the role pane fades in, ending with cleared inline styles and opacity 1.

## 5. Not done / limitations

- App shell (`components/layout/app-shell.tsx`), `modal.tsx`, `drawer.tsx`, `command-palette.tsx` (`lib/motion/presence.ts`), `app/login`, `features/auth/auth-brand-panel.tsx` keep static GSAP. The shell's page entrance is a `gsap.from` before first paint; done lazily the page would paint, then hide, then fade in (a visible flash). The presence overlays need GSAP to run their exit and unmount (`onComplete`); a missing chunk at close time would change behaviour. As the shell is on every signed-in route, lazy overlays would not remove GSAP from those bundles anyway.
- `/pricing` with the API unreachable keeps the policy headline (the same fallback as the landing's pricing section). The page shows no API-only figures, so there is nothing to mark as unavailable; the "0 ريال" is the OD-39 policy text, unchanged.
- No automated test covers the animations (no Playwright visual test exists for them).
- `prefers-reduced-motion`: same branches as before (count-up sets the value directly, tabs set without tween, role pane skips the entrance); not checked with the OS setting turned on.

## 6. Discovered (new issues, not fixed)

- `useReveal` in `lib/motion/hooks.ts` has no callers.
- `publicApi.getPricing()` in `lib/public-api.ts` has no callers after this change.
- `lib/motion/presence.ts:22` — existing `react-hooks/set-state-in-effect` lint warning.
- The Turbopack workspace-root warning (two lockfiles: root and `apps/web`) appears on every build.

## 7. Decisions needed

None.

## 8. Docs updated

- [x] 03-PROGRESS-TRACKER.md (PERF-05 Status/Evidence only)
- [ ] 04-capability-coverage-matrix.md — not affected (no capability change)
- [x] changelog.md (PERF-05 entry)
- [ ] openapi.yaml — no endpoint change
- [ ] ADR — none (no architecture change)
