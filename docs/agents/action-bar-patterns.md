---
title: Action Bar Patterns
description: Page actions, secondary actions and responsive composition rules
status: updated
date: 2026-11-24
---

# Scope

Every page primary action goes through FAB context `SET_ACTION`. Amends
`@docs/ADR/034-primary-action-button.md` and
`@docs/ADR/036-researcher-manage-page.md`. The FAB modes and cleanup rules stay
in `@docs/agents/fab-patterns.md`.

# ActionConfig.secondary

`ActionConfig` lives in `@/components/fab/types.ts`. A page may declare one
or more secondary actions left of the primary:

```ts
interface SecondaryAction {
  label: string;
  icon: ComponentType<{ className?: string }>;
  onAction: () => void | Promise<void>;
}

interface ActionConfig {
  label?: string;
  barLabel?: string;
  onAction: () => void | Promise<void>;
  icon?: ComponentType<{ className?: string }>;
  disabled?: boolean;
  isSaving?: boolean;
  variant?: FabVariant;
  secondary?: SecondaryAction[];
}
```

The page owns the handlers and clears the action with
`dispatch({ type: 'SET_ACTION', config: null })` on unmount.

# Desktop Composition

`ContentActionBar` (CAB) renders inside `<main>`, sticky to the bottom. It
renders the primary as a turquoise action button, preceded by every secondary
as an outline button (`border-border bg-card text-foreground`). The primary
keeps its natural width from `md`.

# Mobile Composition

`QuickActionFab` renders the pill only when there is a primary and no
secondary. With a secondary, or in selection mode, the FAB renders nothing and
the CAB also shows on mobile, sticky inside `<main>`:

- one secondary at natural width;
- the primary stretches with `flex-1`;
- the row keeps bottom safe-area padding.

This keeps destructive and export actions visible without a floating overlay.

# Narrow-Screen Icon Collapse

Below 360px the CAB hides the secondary label with `max-[359px]:sr-only` and
shows only its icon. The button keeps `aria-label={label}` so assistive tech and
tests still read the action name. The primary keeps its label.

# Selection Mode

`SET_SELECTION` takes priority over action and menu modes. On mobile the CAB
renders `[Cancel][Delete (N)]`: Cancel is an outline button with the same
narrow-screen icon collapse, Delete is a destructive button showing
`delete_count`. The FAB pill stays hidden. Clear selection with
`SET_SELECTION, config: null`.

# Page Table

| Page                   | Primary (SET_ACTION)             | Secondary    | Mobile                          |
| ---------------------- | -------------------------------- | ------------ | ------------------------------- |
| Manage study           | Update study → `/research/edit`  | Export data  | CAB, secondary icon below 360px |
| Study                  | Take part / Start                | Share        | CAB; Share alone when no action |
| Record detail          | Edit / Get Report / Share Record | Share Record | CAB                             |
| Report                 | Continue / Remind / Share        | Share        | CAB; Share alone when primary   |
| Practitioner selection | none (card taps)                 | none         | CAB only in selection mode      |
| Researcher home        | Register Survey                  | none         | FAB pill                        |
| Participant home       | Start (first Up next) / Browse   | none         | FAB pill                        |

Selection mode on the practitioner services tab uses the CAB
`[Cancel][Delete (N)]` on mobile even though the page has no page primary.
