---
title: App Bar Patterns
description: Collapsing AppBar mirrors the single PageHeading title, subtitle and smart back navigation
status: updated
date: 2026-12-18
---

# Contract

Every page renders one `PageHeading` as its single body `h1`; `AppBar` mirrors
that heading into the sticky bar and never declares its own `h1`.

```tsx
import { AppBar, PageHeading, type Crumb } from '@/components/app-bar';
<AppBar subtitle={subtitle} parents={parents} />
<PageHeading>{title}</PageHeading>
```

| Prop           | Meaning                                                       |
| -------------- | ------------------------------------------------------------- |
| `subtitle`     | Optional compact subtitle slot. Omit while data is absent.    |
| `parents`      | Ordered `Crumb[]`, root first, current page excluded.         |
| `contextCards` | Defaults to `!parents?.length`. Set only for exceptions.      |
| `title`        | Deprecated and ignored; the body `PageHeading` is the source. |

`PageHeadingProvider` shares the rendered heading text through
`usePageHeading`. No structural title duplicates or stray body `h1`. The study
app bar shows the sponsor organization as subtitle. Page tests mock the
module, stubbing `AppBar` with `data-subtitle`/`data-parents` props and
`PageHeading` as an `h1`.

# Type scale

Headings stay quiet so the page data reads loudest.

- Bar title: `text-bar-title`, 16px.
- Expanded subtitle: scale 1.5, weight 600, about 18px at scroll 0.
- Collapsed subtitle: 12px, weight 400, muted foreground.
- `PageHeading` h1: `text-page-title md:text-page-title-lg`, 18/20px.

# Collapsing title

The bar keeps a constant height at every scroll position.

- Mobile: one 56px row with inline back control, title block and avatar; no
  breadcrumb row, no desktop avatar. From md: a breadcrumb row when `parents`
  is non-empty, no chevron, no avatar, `--app-bar-h` becomes 80px.
- The compact title fades in as the body heading scrolls under the bar and the
  expanded subtitle shrinks into its slot. The 12px top-state shift keeps the
  scaled line centred in the 56px row.

# Home subtitle

`HomeHeader` shows a research quote as a `text-lead-copy` lead line instead of
a greeting, so the display name never repeats the phone chip or the sidebar.

- Pools: `page-header.home_quotes` with `researcher`, `researcher_long`,
  `participant` and `participant_long`.
- Researcher role reads the researcher pools; every other role and guests read
  the participant pools.
- Below 768px only the short pool applies; from 768px the long pool joins it.
- The quote is drawn after mount: the server HTML has an empty subtitle and
  each load picks a fresh quote.

# Smart back

The back control pops in-app history when this session visited another route
(`useBackNavigation` records the marker on route change); cold entries fall
back to an up link to the last parent href, or `/`. Crumbs are real hrefs.

- Top-level pages: no `parents`, no breadcrumb row.
- Detail pages: list ancestors from the sidebar section down to the parent.
- 3+ crumbs collapse on md to `first › … › last`; full trail shows on lg.
- Wizard step navigation stays inside the wizard and the step indicator.

# Top-level titles

Sidebar pill labels stay the source of truth via `useNavTitle`:

```tsx
const title = useNavTitle('/studies', 'studies_title');
<PageHeading>{title}</PageHeading>;
```

- `/` returns the `nav_home` key for every role.
- Any other href returns the current role's pill label matching it.
- The second argument is the fallback outside the sidebar.

# Sticky offsets

`--app-bar-h` is `56px` by default and `80px` only from md when
`data-app-bar-parents` is present (`src/styles/globals.css`); other sticky
elements offset with `sticky top-[var(--app-bar-h)]`.

# Surfaces

`ContentWraper` is a plain surface: never reintroduce `mt-[-24px]`, a header
hairline or an overlapping rounded card. See `@docs/ADR/044-sticky-app-bar.md`
and `@docs/ADR/045-collapsing-app-bar.md`.
