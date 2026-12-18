---
title: Action Bar Patterns
description: Page actions, floating pill CAB on mobile, sticky strip from md and shared variants
status: updated
date: 2026-12-18
---

# Scope

Every page primary action goes through FAB context `SET_ACTION`. Amends
`@docs/ADR/034-primary-action-button.md` and
`@docs/ADR/036-researcher-manage-page.md`. FAB modes and cleanup rules stay in
`@docs/agents/fab-patterns.md`. Page titles come from the collapsing
`PageHeading` app bar with smart back; see `@docs/agents/app-bar-patterns.md`.

# ActionConfig.secondary

`ActionConfig` lives in `@/components/fab/types.ts`. A page may declare one or
more secondary actions left of the primary:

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

# Shared variants

`actionVariantStyles` in `@/components/fab/variant-styles.ts` is the single
class map for FAB and CAB variants (`primary`, `danger`, `secondary`, `ghost`).
Do not fork per-surface variant styling; reuse the map.

# Mobile: floating pill CAB

`ContentActionBar` floats as a pill row at the FAB position (bottom-right with
safe-area inset) when there is a secondary action or an active selection. It
hides on scroll down and reappears on scroll up through `useScrollHide`.

- Secondary actions render as icon-only circles (`h-14 w-14`, secondary
  surface, shadow) left of the primary; their label stays in `aria-label`.
- The primary renders as an `h-14` rounded pill with icon and label.
- Menu mode renders pill buttons with labels hidden on mobile.
- Without a secondary, the page primary stays a FAB pill on mobile and the CAB
  appears from md.

# Desktop: sticky strip

From md the CAB is a sticky bottom strip inside `<main>` with border-top,
translucent background and backdrop blur.

- The primary is an `h-12` rounded pill.
- Secondary actions are borderless ghost buttons with icon and label.
- The strip stays visible on scroll; hide only applies to the floating mobile
  form.

# Selection Mode

`SET_SELECTION` takes priority over action and menu modes. The CAB renders
`[cancel circle][delete pill]` on every viewport: a circular secondary cancel
control (label hidden on mobile, `aria-label` kept) and a destructive pill
showing `delete_count`. The FAB pill stays hidden. Clear selection with
`SET_SELECTION, config: null`.

# Page Table

| Page                   | Primary (SET_ACTION)             | Secondary    | Mobile                     |
| ---------------------- | -------------------------------- | ------------ | -------------------------- |
| Manage study           | Update study → `/research/edit`  | Export data  | Floating pill CAB          |
| Study                  | Take part / Start                | Share        | Floating pill CAB          |
| Record detail          | Edit / Get Report / Share Record | Share Record | Floating pill CAB          |
| Report                 | Continue / Remind / Share        | Share        | Floating pill CAB          |
| Practitioner selection | none (card taps)                 | none         | CAB in selection mode only |
| Researcher home        | Register Survey                  | none         | FAB pill                   |
| Participant home       | Start (first Up next) / Browse   | none         | FAB pill                   |

Selection mode on the practitioner services tab uses the CAB
`[cancel][delete (N)]` on mobile even though the page has no page primary.
