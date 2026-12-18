---
title: Collapsing App Bar
description: Navigation-first collapsing app bar mirrors one body PageHeading and unifies action styling
status: accepted
date: 2026-12-18
---

# Context

ADR 044 unified the header around a sticky `AppBar` that owned the `h1`, but
pages still duplicated titles: a structural `title` prop on the bar plus a body
heading, or stray body `h1` elements. The bar also changed height with parents
on every viewport, phone back navigation relied only on parent links even when
in-app history existed, and mobile action styling diverged between the FAB and
the content action bar.

# Decision

**Single title source.** Pages declare their title once through a body
`PageHeading` (the page's only `h1`). `PageHeadingProvider` publishes the
rendered text; `AppBar` mirrors it and ignores its deprecated `title` prop.

**Collapsing header with constant height.** The body heading renders large at
heading scale with its subtitle. As it scrolls under the bar, the compact bar
title fades in and the expanded subtitle shrinks into its slot. The bar keeps a
constant height:

- `--app-bar-h` is `56px` by default.
- `80px` only from `md` (min-width 768px) when `data-app-bar-parents` is
  present, adding the breadcrumb row above the 56px title row. The media block
  sits after the shell-offset md block in `src/styles/globals.css`.
- Mobile uses one 56px row with inline back control, centered text block and
  avatar. From md there is no chevron and no avatar.

**Smart back.** The back control pops in-app history when the current session
came from another in-app route (tracked in sessionStorage). On cold entries it
falls back to an up link to the last parent href, or `/` without parents.

**Floating pill CAB and shared variants.** `ContentActionBar` becomes a floating
pill row on mobile at the FAB position (icon-only circular secondary, pill
primary, hides on scroll down) and keeps a sticky strip from md with an `h-12`
rounded pill primary and borderless ghost secondary. FAB and CAB share
`actionVariantStyles` (`primary`, `danger`, `secondary`, `ghost`). Structural
title duplicates and stray body `h1` elements are removed; the study app bar
shows the sponsor organization as its subtitle.

# Impact

- One `h1` per page, owned by the body; the app bar cannot drift from it.
- Stable bar height at every scroll position simplifies sticky offsets.
- Back works naturally for in-app navigation and still lands on a parent on
  cold deep links.
- Action surfaces share variants and scroll behavior across mobile and desktop.
- See `@docs/agents/app-bar-patterns.md`,
  `@docs/agents/action-bar-patterns.md` and `@docs/agents/fab-patterns.md`.
