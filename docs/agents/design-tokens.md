---
title: Design Tokens
description: Three-colour palette, token roles, contrast rules, and the mapping from legacy colours
date: 2026-11-13
---

# Overview

Three hues: charcoal (foreground), pale white (background), turquoise (accent).
Red is error and delete; amber is warning. Swiss Modernism 2.0, softened:
grid, hairlines, one accent, 8px radius, Plus Jakarta Sans only.
Source of truth: the `@theme` block in `@/src/styles/globals.css`; overview in
`@docs/agents/design-tokens-theme.md`. Non-CSS consumers read hex from
`@src/styles/tokens.ts`, synced by `tokens.test.ts`; `secondary` is a bordered
surface button, never a turquoise fill.

# Tokens

Contrast is against `paper`. Text needs 4.5, controls and icons need 3.0.

| Token            | Hex       | Contrast | Role                                         |
| ---------------- | --------- | -------- | -------------------------------------------- |
| `charcoal-900`   | `#161C26` | 16.36    | Body text, headings, primary buttons         |
| `charcoal-700`   | `#484D54` | 8.15     | Secondary text; text on tint or muted fills  |
| `charcoal-600`   | `#686C72` | 5.05     | Captions, placeholders; lightest text step   |
| `charcoal-400`   | `#8D8F93` | 3.10     | Input borders, inactive icons; never text    |
| `charcoal-200`   | `#DADBDB` | 1.33     | Hairline dividers                            |
| `charcoal-100`   | `#ECEDEB` | 1.12     | Tracks, disabled and muted fills             |
| `paper`          | `#FAFAF8` | n/a      | Page canvas                                  |
| `surface`        | `#FFFFFF` | 1.05     | Cards, sheets, popovers                      |
| `turquoise`      | `#0ABDC3` | 2.21     | FAB fill only; charcoal-900 on it is 7.39    |
| `turquoise-tint` | `#D8F1F1` | 1.13     | The trail: selected, completed, active       |
| `turquoise-deep` | `#0F7981` | 4.93     | Links, focus and selected rings, progress    |
| `danger`         | `#B3261E` | 6.25     | Error text, delete buttons; white on it 6.54 |
| `danger-tint`    | `#FBEAE8` | 1.11     | Error banner fill                            |
| `warning`        | `#F2B705` | 1.74     | Warning icon fill; charcoal-900 on it 9.40   |
| `warning-deep`   | `#7A5200` | 6.62     | Warning text, icon, border                   |
| `warning-tint`   | `#FDF3D7` | 1.06     | Warning banner fill                          |

# Semantic Aliases

| Alias                       | Maps to                                      | Foreground alias                      |
| --------------------------- | -------------------------------------------- | ------------------------------------- |
| `background`                | `paper`                                      | `foreground` = charcoal-900           |
| `card`, `popover`           | `surface`                                    | `*-foreground` = charcoal-900         |
| `primary`                   | `charcoal-900`                               | `primary-foreground` = paper          |
| `secondary`                 | `turquoise`                                  | `secondary-foreground` = charcoal-900 |
| `accent`                    | `turquoise-tint`                             | `accent-foreground` = charcoal-900    |
| `muted`                     | `charcoal-100`                               | `muted-foreground` = charcoal-600     |
| `destructive`               | `danger`                                     | `destructive-foreground` = surface    |
| `border` / `input` / `ring` | charcoal-200 / charcoal-400 / turquoise-deep | n/a                                   |

# Typography Roles

Role tokens live in the `@theme` block and emit `text-<role>` utilities. Nothing
renders above 24px; weights are 400 or 600 only; metrics use tabular numerals;
no heading uses `font-bold` or `font-extrabold`.

| Role            | Size    | Weight |
| --------------- | ------- | ------ |
| `page-title`    | 18/20px | 600    |
| `lead-copy`     | 14px    | 400    |
| `section-title` | 16/18px | 600    |
| `card-title`    | 16px    | 600    |
| `card-title-sm` | 14px    | 600    |
| `metric`        | 24px    | 600    |
| `bar-title`     | 16px    | 600    |

# Rules

- Solid turquoise fills only the FAB, its desktop and `action` button variants
  (`@docs/ADR/034-primary-action-button.md`).
- Never put white text on turquoise or use turquoise for text or thin lines.
- Tint marks the trail; pair it with a ring or border, check icon, or bold.
- `turquoise-deep` is text-safe on `paper` and `surface` only; else rings and
  icons only. Same for `charcoal-600`, else use `charcoal-700`/`charcoal-900`.
- Hairlines (`border-border`), not shadows (FAB, drawers, popovers). Radius
  `rounded-lg` (8px) for cards, inputs, buttons; pills are full.
- Error and delete share `danger`; warning is tint with `warning-deep` text;
  success is tint plus a check icon (no green).
- No arbitrary hex. Minimum `text-xs` (12px). Touch targets are at least 44px.

# Legacy Mapping

| Legacy                                                    | Replace with                             |
| --------------------------------------------------------- | ---------------------------------------- |
| `bg-secondary`, `bg-[#13c2c2]` button or active state     | `bg-primary` or `bg-accent` + ring       |
| `bg-secondary`, `var(--secondary)` on a bar or dot        | `bg-turquoise-deep`                      |
| `text-secondary`, `text-[#13c2c2]`, `text-teal-*`         | `text-turquoise-deep`                    |
| `text-white` on turquoise                                 | `text-secondary-foreground`              |
| `#2c2f35`, `text-black`, `#000000`                        | `text-foreground`                        |
| `text-gray-500`, `text-gray-600`, `text-gray-400`         | `text-muted-foreground`                  |
| `text-gray-700`, `text-gray-800`                          | `text-charcoal-700`                      |
| `bg-white`                                                | `bg-card`                                |
| `#f9f9f9`, `#f8f8f8`, `#f5f5f5`, `#efefef`, `bg-gray-100` | `bg-muted`                               |
| `border-gray-*`, `border-slate-*`, `#e3e3e3`, `#e5e7eb`   | `border-border` (inputs: `border-input`) |
| `#f5222d`, `#ff0000`, `text-red-*`, `bg-red-*`            | `danger` tokens                          |
| `amber-*`, `#fadb14`, `#fff7e6`                           | `warning` tokens                         |
| `#ebcb8b` (gold halo), `#94A3B8` (score bar)              | `turquoise-deep`, `charcoal-400`         |
| `text-[10px]`, `text-[11px]`                              | `text-xs`                                |
