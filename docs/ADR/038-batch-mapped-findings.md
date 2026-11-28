---
title: Batch Mapped Findings
description: Map each researcher finding to exactly one batch through a FHIR extension on ResearchStudy annotations
status: accepted
date: 2026-12-04
---

# Context

Findings were free-text notes on the study with no link to a batch, so the
UI could not tell which batch a finding belonged to, when it was edited, or
whether a closed batch still owed a finding. The old date rule (a note dated
after the batch ended) guessed the mapping from timestamps.

FHIR R4 already carries findings as `Annotation` entries in
`ResearchStudy.note[]`, which allows 0..*. We need an explicit mapping that
stays inside that resource, a stable edit record, and a public read path that
does not leak findings before a participant joins.

# Decision

**Findings stay annotations.** A finding remains an `Annotation` in
`ResearchStudy.note[]`. No new resource type is introduced; the existing
composer, dashboard query and report reads keep working.

**One batch per finding.** Each finding maps to exactly one batch through a
new extension `findingBatch` with `valueReference` `PlanDefinition/{batchId}`.
Batch labels come from the referenced `PlanDefinition`, never from the text.
A finding without `findingBatch` is a legacy "General" finding and keeps the
old date rule.

**Upsert, not append.** Posting for a batch that already has a finding
replaces that note in place. The write sets `Annotation.time` to the edit
time and adds `findingEdited` (`valueBoolean: true`). The UI shows
"Edited at {date}". One finding per batch, so repeats never duplicate.

**Markdown text.** Finding text is markdown, rendered with the existing
`react-markdown` dependency. No new renderer is added.

**Who can post.** Researchers post for open or closed batches, never for
upcoming batches. The picker hides upcoming batches and disables the CTA
until a valid batch is chosen.

**Finding-due rule.** A study is finding-due when a closed batch (`end` <
today) has no mapped finding and no legacy note dated after that batch's
`end`. The rule lives in one helper shared by the status chip, the home
aggregate and the batch timeline.

**Per-batch response count.** Participant count for a batch comes from one
`GET /fhir/QuestionnaireResponse` per batch questionnaire:

```
_summary=count&questionnaire={canonical}&status=completed
&authored=ge{start}&authored=le{end}
```

Take the highest `total` across the batch's questionnaires. Cards and the
manage page focus on the open batch; with no open batch they fall back to
the study-wide `ResearchSubject` count (`useStudyParticipantCount`).

**Locked feed items.** On participant surfaces, findings of unjoined studies
render as a blurred placeholder with "Join this study to read its findings."
and the real text is not put in the DOM. The text still travels in the
public `ResearchStudy` payload; server-side filtering is deferred to a later
change.

**Extension URLs.** Both `FhirExtensionUrls` keys live only in
`@src/utils/fhir/extensions.ts` per `@src/utils/fhir/AGENTS.md`, and the
drift guard in `@src/utils/fhir/__tests__/extensions.test.ts` lists every
key.

# Impact

- Findings become batch-scoped; home and manage cards can show per-batch
  status and counts without guessing from dates.
- Legacy notes keep rendering as "General" findings, so no migration is
  required for existing studies.
- The edit path is an upsert, which keeps `note[]` at one entry per batch and
  makes "Edited at" reliable.
- Participant lock states are cosmetic for now: the text is public until the
  BFF filters findings for non-joined studies.
- The research messages gain batch, edit and lock strings in en and id.
- This ADR amends ADR 036's home and manage layout; see its Amendment.
