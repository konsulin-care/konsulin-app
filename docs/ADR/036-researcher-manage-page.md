---
title: Researcher Manage Page
description: A dedicated researcher study manage page that owns the composer, share, edit and export actions
status: accepted
date: 2026-11-27
---

# Context

The researcher home study card had three equal-weight actions and exposed
the raw study URL. It was unclear which action mattered, and share, edit and
export had no home. The home page mixed at-a-glance information with
management actions that belong to a single study, so those actions need a
stable, linkable destination.

# Decision

**Route and guard.** The manage page lives at `/research/manage?id=` and
uses the same researcher-only guard as `@src/app/research/edit/page.tsx`,
reading the researcher dashboard query and selecting the study by `?id`.

**A page, not a drawer.** ADR 018 standardises drawers for focused tasks,
but manage needs a linkable address and room for the export section. It
mirrors the participant study page (`grid gap-6 lg:grid-cols-3`, main column
`lg:col-span-2`).

**Status rule.** `researcherStudyStatus` uses the first match that applies:

1. `finding-due`: a batch ended before today and no finding was posted
   after that batch ended. This mirrors `nextResearcherStep`.
2. `open`: a batch spans today; the chip carries the closing date.
3. `upcoming`: the next batch starts after today; the chip carries the
   opening date.
4. `finished`: none of the above.

**Home card and composer.** The home card shows the sponsor, title, status
chip, batch segments and progress with one "Manage study" link. The composer
lives on the manage page, and home section 03 "What you have given back"
becomes a read-only list.

**One turquoise action.** Per ADR 034 exactly one `Button variant='action'`
appears per screen. Every other button uses the charcoal `default` variant.

**Share link.** Share shows the absolute `window.location.origin +
'/study?id=' + id` and "Copy link" copies it, confirming "Link copied.".

**Export is a placeholder.** The Export button reveals an inline
`role=status` coming-soon banner; format and anonymisation are deferred.

# Impact

- The home and manage tests change; the composer now lives on manage.
- The en and id research messages grow with the new page strings.
- This ADR amends ADR 034: secondary manage card buttons use the charcoal
  `default` variant, while the single turquoise action rule still holds.

# Amendment

`@docs/ADR/038-batch-mapped-findings.md` supersedes the home-card, composer
and manage-card sections above; the route, guard and status rule still apply.

- **Page actions.** Update study is the primary and Export data the
  secondary, both dispatched through `SET_ACTION` (ADR 034 Amendment).
  Update study opens `/research/edit?id=X&page=title`. Choosing Export data
  reveals the existing coming-soon status.
- **Header.** The share icon stays in the header. The pencil edit icon and
  the separate header export button are removed.
- **Findings inline.** The finding drawer and "Post finding" button are
  removed. Each batch row owns a markdown textarea capped at 100 words with
  an `n/100` counter. Upcoming batches show no composer; open and closed
  batches stay editable after close.
- In-card buttons are limited to per-item actions in lists.

# Amendment

- **Layout.** The manage page adopts `PageLayout variant='wide'` per
  `@docs/ADR/031-responsive-app-shell.md` with standard `px-4` padding; the
  local `max-w-6xl` container and the two-column grid are removed.
- **Batch navigation.** The batch selector index rail is removed. The batch
  accordion is the sole batch navigation, with one batch always open and the
  actionable batch (open, else owing a finding, else first) open by default.
- **Disclosure.** Each batch disclosure button spans the full header row,
  with the chevron inside the button.
