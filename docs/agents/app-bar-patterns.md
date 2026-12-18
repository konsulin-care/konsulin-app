---
title: App Bar Patterns
description: Collapsing AppBar mirrors the single PageHeading title, subtitle and smart back navigation
status: updated
date: 2026-12-18
---

# Contract

Every page renders exactly one `PageHeading` in the body as its single `h1`.
`AppBar` from `@/components/app-bar` mirrors that heading text into the sticky
bar and never declares its own `h1`.

```tsx
import { AppBar, PageHeading, type Crumb } from '@/components/app-bar';
<AppBar subtitle={subtitle} parents={parents} />
<PageHeading>{title}</PageHeading>
```

| Prop           | Meaning                                                              |
| -------------- | -------------------------------------------------------------------- |
| `subtitle`     | Optional compact subtitle slot. Omit while data is absent.           |
| `parents`      | Ordered `Crumb[]`, root first, current page excluded.                |
| `contextCards` | Defaults to `!parents?.length`. Set explicitly only for exceptions.  |
| `title`        | Deprecated and ignored; the body `PageHeading` is the single source. |

`PageHeadingProvider` (mounted by app chrome) shares the rendered heading text
through `usePageHeading`. Do not add structural title duplicates or stray body
`h1` elements. The study app bar shows the sponsor organization as subtitle.

# Collapsing title

The bar keeps a constant height at every scroll position.

- Mobile: one 56px row with the inline back control, centered title block and
  avatar. There is no breadcrumb row and no desktop avatar.
- From md: a breadcrumb row when `parents` is non-empty plus a 56px title row.
  No chevron and no avatar; `--app-bar-h` becomes 80px when parents exist.
- The body heading renders large at heading scale. As it scrolls under the bar
  the compact bar title fades in while the expanded subtitle scales into its
  slot.

# Smart back

The back control pops in-app history when this session previously visited
another in-app route (`useBackNavigation` records the marker on route change).
On cold entries it falls back to an up link to the last parent href, or `/`
when there are no parents. Crumbs are always real hrefs.

- Top-level pages: no `parents`, no breadcrumb row.
- Detail pages: list ancestors from the sidebar section down to the parent.
- 3+ crumbs collapse on md to `first › … › last`; the full trail shows on lg.
- Wizard step navigation stays inside the wizard and the step indicator.

# Top-level titles

Sidebar pill labels stay the source of truth via `useNavTitle`:

```tsx
const title = useNavTitle('/studies', 'studies_title');
<PageHeading>{title}</PageHeading>;
```

- `/` returns the `nav_home` key for every role.
- Any other href returns the current role's pill label matching that href.
- The second argument is the fallback outside the sidebar.

# Test mock

Page tests mock the module and assert props through data attributes:

```tsx
vi.mock('@/components/app-bar', async () => ({
  AppBar: ({ subtitle, parents }: AppBarStubProps) => (
    <header
      data-testid='app-bar'
      data-subtitle={subtitle ?? ''}
      data-parents={JSON.stringify(parents ?? [])}
    />
  ),
  PageHeading: ({ children }: { children: ReactNode }) => <h1>{children}</h1>,
  useNavTitle: () => 'Sidebar label'
}));
```

# Sticky offsets

`--app-bar-h` is `56px` by default and `80px` only from md when
`data-app-bar-parents` is present (`src/styles/globals.css`). Other sticky
elements offset with `sticky top-[var(--app-bar-h)]`; the research form side
column sizes with `lg:h-[calc(100dvh-var(--app-bar-h))]`.

# Surfaces

`ContentWraper` is a plain surface. Never reintroduce `mt-[-24px]`, a header
hairline or an overlapping rounded card. See `@docs/ADR/044-sticky-app-bar.md`
and `@docs/ADR/045-collapsing-app-bar.md`.
