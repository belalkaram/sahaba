# Task: polish the public landing page, login and student registration (16 changes)

You are working in the Sahaba LMS repository. Implement every item below, verify it in a real browser, and report what you actually ran. The owner has approved this scope; do not add features or refactor beyond it.

## 1. Before you write code

1. Read `AGENTS.md`, `CLAUDE.md`, `prompts/recovery/02-OPERATING-RULES.md` and `apps/web/AGENTS.md`. Next.js 16 has breaking changes: read its bundled docs before using an API you are unsure of.
2. Read `docs/design/LANDING-REDESIGN-PLAN.md` and `docs/recovery-reports/LANDING-V2.md` for the decisions behind the current page.
3. Run `git branch --show-current`. Work only on the current person's own branch (`belal` or `abdallah`). Never push to `main`. Commit, push or open a PR only if the user asks.
4. Take "before" screenshots of `/`, `/login` and `/register` at 375px and 1440px.

All paths below are relative to `apps/web/src/`.

| File | Contains |
|---|---|
| `app/page.tsx` | Section order and server data |
| `features/landing/landing-hero.tsx` | Hero (1, 2) |
| `features/landing/trust-strip.tsx` | Platform numbers and academies strip (3) |
| `features/landing/story-sections.tsx` | `ProblemSolution` (4), `Services` (5), `Security` (9), `Analytics` (10), shared `SectionHeading` |
| `features/landing/role-features.tsx` | Role tabs, features and screens (6) |
| `features/landing/showcase.tsx` | `AcademyCard`, `TeacherCard`, `Rail`, `AcademiesSection` (7), `TeachersSection` (8) |
| `features/landing/pricing-section.tsx` | Pricing points (11) |
| `features/landing/landing-sections.tsx` | `Testimonials` (12) |
| `features/landing/landing-motion.tsx` | GSAP island: `data-reveal`, `data-converge`, `dragRails()` for `[data-rail]` |
| `features/landing/content.ts` | All landing copy |
| `components/layout/public-chrome.tsx` | `PublicHeader` (13), `PublicFooter` (16) |
| `components/ui/tabs.tsx`, `app/login/page.tsx` | Login tabs (14) |
| `features/registration/registration-flow.tsx`, `step-review.tsx` | Registration buttons (15) |

## 2. Rules for every item

- **Which screens change.** "Mobile" means below the `sm` breakpoint (640px).
  - Mobile and web: **7, 8, 11, 12, 14, 16**, plus the visibility rule in **3**.
  - Mobile only: **1, 2, 4, 5, 6, 9, 10, 13, 15**. The desktop layout must look the same as before. Item 13 covers the collapsed menu wherever it is shown (below `xl`).
- The site is Arabic and RTL. Use logical utilities (`ps/pe`, `ms/me`, `start/end`, `text-start`) and the icons in `components/icons/directional.tsx` for anything directional.
- Use the existing design tokens and components (`buttonClasses`, `Badge`, `glass`, `arch`, `bg-primary-subtle`...). No hard-coded colours, no new dependencies.
- Keep the Saudi-dialect voice for any new or shortened copy. Do not invent claims or numbers.
- Keep sections server components unless they need state. Put interactivity in small client components.
- Keep `data-reveal`, `data-converge`, `data-bar` and `data-hero-*` attributes working. No content may stay hidden if JavaScript or GSAP fails.
- Body text on mobile must not go below 11px, and tap targets must be at least 40px high.
- No horizontal page scroll and no clipped text at 360px. Use `min-w-0` on grid children.

## 3. The 16 changes

### Hero

**1. Three benefits in one row (mobile).** The `<ul>` with «بيانات كل أكاديمية في قاعدتها», «التحضير بمسحة جوال» and «ولي الأمر يدري أول بأول» wraps today as two plus one. Use `grid-cols-3` with small text and the check icon. A phrase may wrap to two lines inside its column, but all three stay in one row.

**2. Centre the eyebrow (mobile).** Centre «منصتك التعليمية على السحابة — للمراكز والأكاديميات» horizontally. It is an inline-block inside `HeroLine`, so centre its wrapper. The headline, description and buttons keep their alignment.

### Trust strip

**3. Hide small numbers, show the academies (mobile and web).**
- Show the statistics only when `stats.academies_count >= 10`. Put the threshold in a named constant.
- Below 10, or when `stats` is null, show no numbers at all. Never fall back to sample numbers.
- Always show the real academies from the `academies` prop, under the existing line «أكاديميات ومراكز شغّالة على سحابة».
- If there are no academies and no numbers to show, render nothing (no empty band).
- Redesign it as one tidy surface: each academy is a neat chip or small card with its logo and name. One academy is centred and must look intentional; several wrap or scroll cleanly. When numbers do show, use evenly spaced cells with the icon, value and label aligned.
- Delete what this makes unused: `LANDING_SAMPLE_STATS`, `LogoMark`, and `STATS` / `LOGOS` in `content.ts`. Update `HAS_SAMPLE_CONTENT` or delete it if nothing imports it. Update the outdated comments in `trust-strip.tsx` and `server-data.ts`.

### Story sections

**4. Problem cards, two per row (mobile).** Five `PROBLEM.pains` cards: two per row, and the fifth spans the full row. Reduce padding and icon size, and keep cards in a row the same height. At `lg` keep the current single column and its converge animation.

**5. Online and in-person side by side (mobile).** Put the two `SERVICES` cards («تعليم أونلاين» and «تعليم حضوري») next to each other in two columns. Inside each card:
- the service icon sits beside its title, with the description below at full width;
- the four items stack in one column;
- each item has its icon **beside** its title (for example «مشغّل يحفظ وين وقفت»), with the text below both.

Each card is only about 165px wide at 375px, so use compact padding and small icons.

**6. Role features (mobile).** Applies to all five roles.
- The four feature cards become two per row.
- The `screens` list («وش يشوف الطالب» and its equivalents) becomes three boxes per row, with centred text that may wrap. Lists of 6 and 8 items must both look tidy.

**9. Security, two per row (mobile).** The four `SECURITY.points` cards become two per row, with the icon beside the title and the text below.

**10. Analytics, three side by side (mobile).** The three `ANALYTICS.features` rows become three columns, with the icon on top and centred title and text. Shorten the copy on mobile if it becomes too tall. The metrics panel is unchanged.

### Academies and teachers

**7. Academies slider and card (mobile and web).**

Slider: build one reusable component that replaces `Rail` and is used by items 7 and 8.
- Native horizontal scroll with scroll-snap. Mobile shows one card with the edge of the next visible; tablet shows two; desktop shows three.
- Previous and next buttons with Arabic `aria-label`s, disabled at the ends, plus position dots. Hide both when everything fits.
- One item: a single centred card at a sensible maximum width, with no controls. When all items fit, centre them.
- In RTL browsers `scrollLeft` is zero or negative. Compute positions from element geometry or use `scrollIntoView({ inline: 'start', block: 'nearest' })`, and make sure the page itself does not scroll vertically.
- Keyboard focus on a card brings it into view. No autoplay. Honour `prefers-reduced-motion`.
- `dragRails()` in `landing-motion.tsx` was written for a rail that is a grid on desktop. Now that desktop scrolls, check that mouse dragging does not fight scroll-snap and that a drag does not trigger a click on a card link. Fix or remove it.

`AcademyCard`: redesign it.
- A brand band using `academy.primary_color`, with a token fallback when it is null. The colour is decorative only: never place text on it, because contrast is not guaranteed.
- A larger logo overlapping the band, with the existing `SafeImage` fallback.
- Name, kind and city, featured badge, tagline, service badges («أونلاين», «حضوري») and counts. Omit missing values rather than showing blanks or zeros.
- A full-width «شوف الصفحة» button linking to `academy.academy_url`. Equal card heights within a row.

Section button: «تصفّح الدليل كامل» floats beside the heading today. Move it below the slider, centred, on mobile and web. Then remove the `mb-12` workaround and the extra gap it leaves around the heading.

**8. Teachers slider and card (mobile and web).** Use the same slider and the same button placement for «كل المعلمين». Redesign `TeacherCard` with a larger photo (keep the first-letter fallback), name, headline, academy link, course count when it is not null, featured mark and a full-width «شوف صفحته» button.

`AcademyCard` and `TeacherCard` are also used in `features/directory/directory-view.tsx` (`/academies` and `/teachers`), so both must look right there too. `features/public-academy/list-sections.tsx` has its own separate `TeacherCard`: do not touch it.

### Pricing and testimonials

**11. Pricing points (mobile and web).** Three cards in one row at every width, with the icon **beside** the title and the text below both. At 375px a card is only about 109px wide, so on mobile use a small icon without its arch background, tight padding and a shorter version of the copy. The meaning must stay exactly the same (OD-39). The full copy stays on larger screens.

**12. Moving testimonials (mobile and web).** Replace the grid with one continuous row that moves by itself from right to left.
- CSS `transform` animation, linear, slow enough to read, with a seamless loop. In RTL the overflow extends to the left, so check the real direction in the browser.
- There are only three testimonials: repeat them enough times that a wide desktop never shows a gap. Repeated copies are `aria-hidden` and contain nothing focusable.
- Pause on hover, on touch and on keyboard focus, and provide a small visible pause/play button with an Arabic label.
- With `prefers-reduced-motion`, show a normal swipeable row with no duplicates. `globals.css` shortens every animation in that mode, so handle this case explicitly.
- Keep the `SampleTag` and every `sample: true` mark. These testimonials are fictional and the release gate must keep reporting them.

### Header and footer (shared by all public pages)

**13. Mobile menu (collapsed menu only).** Each link in `#public-mobile-menu` becomes a polished row: a leading icon in a small tinted square, the label, and `IconChevronNext` at the inline end. Add subtle separators, a pressed state and a highlight for the current page. Keep the open animation, `inert`, Escape and outside-tap closing, and the two buttons at the bottom. The menu must scroll if it is taller than a short screen.

**16. Centre the footer (mobile and web).** Centre the logo, description, column titles, links and copyright line. On mobile keep the link columns two per row. On web the columns stay side by side with centred text.

### Login and registration

**14. Full-width login tabs (mobile and web).** «البريد وكلمة المرور» and «كود الدخول» fill the whole form width, half each. Add an opt-in `fullWidth` prop to `Tabs` and use it only in `app/login/page.tsx`; every other use of `Tabs` must look unchanged. The indicator is measured only when the active tab changes, so also re-measure it on resize (`ResizeObserver`). The text must fit at 360px.

**15. Registration buttons side by side (mobile).** In `registration-flow.tsx`, put «السابق» and «التالي» / «أرسل الطلب» in one row with equal widths, «السابق» on the right (inline start). Do the same for the two final buttons in `RegistrationDone` (`step-review.tsx`). Keep the DOM order matching the visual order.

## 4. Verification

Run from `apps/web`:

```
npx tsc --noEmit
npm run lint
npm run lint:design
npm test
npm run build
```

If one already failed before your change, show that and say so. Do not hide it.

Then check in a real browser:

- `/`, `/login`, `/register`, `/academies`, `/teachers` and `/pricing` at 360, 375, 430, 768, 1024 and 1440px, in light and dark themes.
- At every width: `document.documentElement.scrollWidth <= document.documentElement.clientWidth`, no clipped text, no console errors.
- Mobile-only items: compare desktop with your "before" screenshots.
- Trust strip: 9 academies, 10 academies, null stats, one academy, no academies.
- Slider: 1, 2, 3 and 6 items; touch, mouse, buttons and keyboard; clicking a card link still works.
- Cards: long name, missing logo or photo, missing city, tagline and counts.
- Testimonials: right-to-left movement, seamless loop, pause control, reduced motion.
- Login: both tabs still sign in, and the indicator is correct after rotating the screen.
- Registration: moving back and forward keeps the entered data.

Use temporary mock data for these cases and remove it before you finish. Do not submit test registrations to a production API.

## 5. Finish

- Update `docs/project-management/changelog.md`, `docs/project-management/current-state.md` and the LANDING-V2 rows in `prompts/recovery/03-PROGRESS-TRACKER.md`. Use `VERIFIED` only for what you verified.
- Report: each of the 16 items with its status and files, the commands you ran with their results, before and after screenshots at 375px and 1440px, and anything not done or not checked.

If an item conflicts with the code or cannot fit legibly, stop on that item, explain the problem with a screenshot and propose an alternative. Do not silently change the request.
