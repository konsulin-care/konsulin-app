---
title: Sticky App Bar
description: One sticky app bar with title, subtitle and breadcrumbs replaces PageHeader and the negative-margin overlap
status: accepted
date: 2026-12-17
---

# Context

Pages shared one `PageHeader` that did too many jobs: back button, title,
identity avatar, upcoming-session reminder, research widget and admin clinic
card. Its height changed with role, route and data, and the back button was
absolutely positioned outside the layout flow.

Body content overlapped the header on purpose. `PageHeader` ended with `pb-8`
and 25 places pulled content up with `mt-[-24px]`, either inside
`ContentWraper` or inline. That only worked while the header height stayed
predictable, which it did not. Pages that skipped the margin looked different,
and the paper band plus overlapping rounded card was the visible symptom.

Back navigation was also mixed: some routes passed `backRoute`, unknown routes
called `router.back()`, and the research wizard used the same chevron to step
through the form. Titles were sometimes hardcoded and duplicated as an in-body
`h1`.

# Decision

**One sticky `AppBar`** at `@/components/app-bar`, rendered by every page.

- `sticky top-0 z-20 bg-background px-4 border-b`. The hairline is transparent
  until `window.scrollY > 0`. Below the sidebar (`z-30`), overlays (`z-40`) and
  drawers (`z-50`) per ADR 031.
- Material style: a left-aligned single `<h1>` (truncate) with an optional
  `subtitle` line inside the 56px row. Pages render no second `h1`.
- Props: `{ title, subtitle?, parents?, contextCards? }`. No actions slot.
  Page actions stay in `ContentActionBar` and the FAB. The only trailing item
  is the phone-only avatar (`md:hidden`), because phones have no sidebar
  account menu.
- `parents: Crumb[]` (`{ label, href }`, root first, current page excluded) is
  hierarchical Up. md+ shows a breadcrumb trail; 3+ parents collapse to
  `first › … › last` on md with the middle in an ellipsis dropdown, full trail
  on lg. Phones show a single `‹ {last parent}` link. Crumbs are always real
  hrefs, never `router.back()`, so browser Back stays chronological. Top-level
  pages declare no parents and get no back control.
- An undefined crumb label renders a skeleton while entity data loads.
- Top-level titles match the sidebar through `useNavTitle(href)`, which reads
  the role's pill label key (or `nav_home` for `/`). Pages not in the sidebar
  pass their own translation key.

**Size token.** `--app-bar-h` is `56px`, and `80px` under
`:root:has([data-app-bar-parents])`. `html { scroll-padding-top: var(--app-bar-h) }`
keeps anchors clear. Other sticky bars offset with
`top-[var(--app-bar-h)]`.

**Context cards.** Upcoming session, research widget, See All and the admin
clinic card move to `PageContextCards`, rendered by `AppBar` below the sticky
bar on hub (parent-less) pages only. Gating helpers are unchanged.

**No overlap.** `ContentWraper` is a plain surface: no `mt-[-24px]`, no top
border, no rounded bottom. Inline overlap containers are replaced by it.

**Leaving a dirty form.** The research edit form calls
`useUnsavedChangesGuard(isDirty)`: `beforeunload` is prevented and in-app links
to another pathname confirm first. Same-pathname links (wizard `?page=`) never
prompt. The register form persists drafts to localStorage, so it has no guard.

# Impact

- One header contract at every width. No magic margins, no per-page gaps.
- Navigation is predictable: crumbs and the parent link go to a known parent,
  even on a cold deep link.
- Sidebar labels are verb like ("View Schedule"), so top-level titles and the
  first crumb read that way too.
- Detail pages no longer show the reminder or research cards; hub pages do.
- `page-header.tsx`, `getPageIndicator`, `getDefaultBackRoute` and the
  `backRoute`/`pageIndicator` props are gone.
- See `@docs/agents/app-bar-patterns.md` for how a page declares its bar.
