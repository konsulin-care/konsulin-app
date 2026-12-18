---
title: FAB Transformation Patterns
description: Floating Action Button — modes, action/selection state wiring, shared variants and cleanup rules
status: updated
date: 2026-12-18
---

# Architecture

`QuickActionFab` reads one reducer context — `FabProvider` in
`@/context/fabContext`, accessed via `useFab()`. Page content dispatches
`FabAction` values (`SET_ACTION` / `SET_SELECTION` / `SET_MENU`).

Priority (`resolveMode`): **Selection (delete) > Action (save) > Menu >
idle (speed-dial)**. Selection mode suppresses all other modes. Page titles
and smart back belong to the collapsing `PageHeading` app bar; see
`@docs/agents/app-bar-patterns.md`.

# Three Modes

| Mode       | Dispatch                 | UI                                     |
| ---------- | ------------------------ | -------------------------------------- |
| Selection  | `SET_SELECTION`          | Delegated to the CAB on every viewport |
| Action     | `SET_ACTION`             | Labeled pill or icon-only circle       |
| Speed-dial | none (idle) / `SET_MENU` | `+` icon → role pills                  |

The speed-dial toggle label comes from `page-header.open_menu` /
`page-header.close_menu`. From 768px the action, selection and menu modes render
in the rail/sidebar or the CAB (see ADR 031 and ADR 032), except the page
primary action which renders in `ContentActionBar` from md.

# Shared Variants and Scroll Hide

Variant classes live in `actionVariantStyles`
(`@/components/fab/variant-styles.ts`) and are shared with `ContentActionBar`:
`primary`, `danger`, `secondary`, `ghost`. Use them instead of local class
sets.

`useScrollHide` hides the FAB on scroll down past the threshold and shows it on
scroll up. Action, selection and menu modes count as interactive and stay
visible; idle speed-dial hides on scroll.

# Page Actions and Secondary Actions

Every page primary goes through `SET_ACTION`; see
`@docs/agents/action-bar-patterns.md` for `ActionConfig.secondary`, the
floating pill CAB on mobile and the sticky strip from md. A secondary or an
active selection hands the mobile action UI to `ContentActionBar` and hides the
FAB pill.

The all-studies page (`/studies`) dispatches no action. The research form pages
dispatch Next/Submit through `use-fab-action.ts`.

# Wiring Action State

```tsx
import { useFab } from '@/context/fabContext';

function MyPage() {
  const { dispatch } = useFab();
  useEffect(() => {
    dispatch({
      type: 'SET_ACTION',
      config: { label: 'Book Now', onAction: () => handleSubmit() }
    });
    return () => dispatch({ type: 'SET_ACTION', config: null }); // REQUIRED
  }, [dispatch]);
}
```

The `config: null` cleanup is required — without it the FAB stays in action
mode after the page unmounts.

# Icon-only FAB with a Bar Label

Omit `label` to render the phone FAB as an icon-only circle and pass the
visible text as `barLabel`. `ContentActionBar` renders `barLabel ?? label`, so
wide viewports still show a named action:

```tsx
config: { barLabel: t('next_step'), icon: ChevronRight, onAction }
```

The research form advance action uses this (`use-fab-action.ts`).

# Ref Pattern for onAction Closures

`onAction` is captured when `SET_ACTION` fires. Store the handler in a ref
(see `use-booking-form.ts`) and call `ref.current()` inside `onAction` to
avoid stale closures. Re-dispatch `config: null` when the action is no
longer valid, and always return the cleanup.

# Wiring Selection State

```tsx
const { dispatch } = useFab();
useEffect(() => {
  dispatch({
    type: 'SET_SELECTION',
    config: {
      count: selectedIds.length,
      onDelete: handleBulkDelete,
      onCancel: clearSelection
    }
  });
  return () => dispatch({ type: 'SET_SELECTION', config: null });
}, [selectedIds, dispatch]);
```

Selection mode takes highest priority — overrides both action and speed-dial.

# Report Page FAB

Four `/report` states in priority order: see `@docs/agents/report-fab-states.md`.
