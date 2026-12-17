---
title: App Bar Patterns
description: How a page declares its sticky AppBar title, subtitle and breadcrumb parents
status: updated
date: 2026-12-17
---

# Contract

`AppBar` from `@/components/app-bar` replaces the old `PageHeader`.

```tsx
import { AppBar, useNavTitle, type Crumb } from '@/components/app-bar';

<AppBar title={title} subtitle={subtitle} parents={parents} />;
```

| Prop           | Meaning                                                                 |
| -------------- | ----------------------------------------------------------------------- |
| `title`        | Required `h1` text. The page must render no other `h1`.                 |
| `subtitle`     | Optional second line (counts, dates, names). Omit while data is absent. |
| `parents`      | Ordered `Crumb[]`, root first, current page excluded.                   |
| `contextCards` | Defaults to `!parents?.length`. Set explicitly only for exceptions.     |

`AppBar` renders sticky (`top-0 z-20`, hairline after scroll), the parents row
when `parents` is non-empty, the phone avatar, and `PageContextCards` on hub
pages. It is a direct child of the page's top-level container.

# Top-level titles

The sidebar pill labels are the source of truth. Use `useNavTitle`:

```tsx
const title = useNavTitle('/studies', 'studies_title');
```

- `/` returns the `nav_home` key for every role.
- Any other href returns the current role's pill label whose `href` matches.
- A second argument is the fallback for destinations outside the sidebar.

Do not duplicate the sidebar wording by hand.

# Breadcrumbs

Crumbs are `{ label, href }`. `label` may be `undefined` while entity data
loads; the bar renders a skeleton. Every crumb is a real `href`, never
`router.back()`.

```tsx
const parents: Crumb[] = [
  { label: useNavTitle('/studies', 'studies_title'), href: '/studies' },
  { label: study?.title, href: `/study?id=${studyId}` }
];
```

- Top-level pages: no `parents`, no back control.
- Detail pages: list ancestors from the sidebar section down to the parent.
- 3+ crumbs collapse on md to `first › … › last`; the full trail shows on lg.
- Phones get one `‹ {last parent}` link. Wizard step navigation stays inside
  the wizard and the step indicator.

# Test mock

Page tests mock the module and assert props through data attributes:

```tsx
vi.mock('@/components/app-bar', async () => ({
  AppBar: ({ title, subtitle, parents }: AppBarStubProps) => (
    <header
      data-testid='app-bar'
      data-title={title}
      data-subtitle={subtitle ?? ''}
      data-parents={JSON.stringify(parents ?? [])}
    />
  ),
  useNavTitle: () => 'Sidebar label'
}));
```

Tests that render a migrated component without mocking it must add this mock.

# Sticky offsets

`--app-bar-h` is `56px`, or `80px` when `data-app-bar-parents` is present
(`src/styles/globals.css`). Any other sticky element inside a page offsets
itself:

```
sticky top-[var(--app-bar-h)]
```

The research form side column also sizes with
`lg:h-[calc(100dvh-var(--app-bar-h))]`. Do not hardcode `top-0` or pixel
values.

# Surfaces

`ContentWraper` is a plain surface. Never reintroduce `mt-[-24px]`, a header
hairline or an overlapping rounded card. See
`@docs/ADR/044-sticky-app-bar.md`.
