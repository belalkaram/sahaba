# ADR-010 — One dropdown and one date picker for the whole web app

**Status:** Accepted (owner request, 2026-12-01)
**Date:** 2026-12-01
**Related:** UI-SELECT-1, UI-DATE-1, COPY-SA-2

## Context

The web app had two kinds of dropdown: the shared `Select` (a styled native `<select>`) and about 45 raw
`<select>` elements, each with its own classes. Dates used the browser's native `date` / `datetime-local` inputs.
Native controls look different in every browser and OS, cannot be searched, ignore the design tokens in their
popups, and the native date popup is hard to use in Arabic and RTL. The owner asked for a good ready-made
library for dropdowns and for dates, used everywhere in the project.

## Decision

- **Dropdowns:** `react-select` (5.x) behind `components/ui/select.tsx`.
  - Search turns on automatically for lists longer than 7 options.
  - RTL is on, the menu renders in a portal above modals and drawers, keyboard and screen-reader support are built in.
  - `name` + `required` keep native form submission and validation.
- **Dates:** `@daypicker/react` (DayPicker 10, the package name the maintainers recommend over
  `react-day-picker`) + `date-fns`, behind `components/ui/date-picker.tsx`.
  - Positioning comes from `@floating-ui/react`.
  - The calendar uses the `ar-SA` locale with Arabic digits, and month and year menus for fast jumps.
  - It has "اليوم" / "مسح" / "تم" actions, hour and minute pickers for date + time, and shows the Hijri equivalent.
- **The component APIs stay close to the native controls**, so screens migrate without rewiring and APIs do not change:
  - `Select` takes `options` or `<option>`/`<optgroup>` children.
  - `onChange` receives `{ target: { value, name } }`.
  - `DatePicker` values stay `YYYY-MM-DD` / `YYYY-MM-DDTHH:mm`.
- **Rule:** no raw `<select>`, `type="date"` or `type="datetime-local"` in `apps/web/src`. Use `Select` / `DatePicker`.

## Options considered

- **Radix Select / Headless UI Listbox:** good accessibility, but no built-in search, and RTL anchoring needs extra work.
- **MUI / Ant Design pickers:** they bring a second design system and a large bundle.
- **Keep native controls:** rejected by the owner (look and usability).

## Consequences

- About 60 kB gzipped more JavaScript on screens that use these controls. They are client components already.
- Library CSS (`@daypicker/react/style.css`) is themed through the design tokens in `globals.css` (`.date-picker-pop`).
- Automated tests that drove native `<select>` with `selectOption()` must click the combobox and pick the option instead.
  None of the current e2e flows did.
