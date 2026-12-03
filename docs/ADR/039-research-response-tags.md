---
title: Research Response Tags
description: Count research responses and people from tagged QuestionnaireResponse reads instead of entry reads
status: accepted
date: 2026-12-10
---

# Context

Researcher surfaces showed inflated numbers. Two causes:

1. The researcher study and subject queries searched on
   `principalInvestigator`, which Blaze ignores. The valid R4 code is
   `principalinvestigator` (all lowercase), so the queries returned every
   study and every subject, not only the researcher's own.
2. Researcher numbers came from entry reads of `QuestionnaireResponse`. The
   BFF denies researchers entry reads of that resource; only `_summary=count`
   is allowed. Entry-based counts therefore could not work against the real
   backend, even on localhost.

We need a counting model that is correct under the BFF's access rules and
keeps participant-facing counts unchanged.

# Decision

**Fix the case.** All researcher queries use the R4 code
`principalinvestigator`.

**Tag at submit.** Each completed research `QuestionnaireResponse` carries
`meta.tag` codings, written on submit:

```
{ system: FhirSystems.researchStudy,     code: studyId }
{ system: FhirSystems.researchBatch,     code: batchId }
{ system: FhirSystems.researchMilestone, code: 'batch-complete' }
```

The milestone tag is added only to the response that first completes the
participant's batch. A single write path owns the tags.

**Count-only queries.** Every researcher number is a `_summary=count`
`QuestionnaireResponse` read filtered by those tags. No entry reads, no
client-side aggregation:

- responses = completed responses tagged with the batch
  (`_tag=batch, status=completed`);
- people = completions, i.e. responses also tagged with the
  `batch-complete` milestone.

Tag tokens are `system|code`, URI-encoded. Verified against localhost Blaze
and the BFF.

**Definitions.** "Responses" counts completed batch responses. "People"
counts participants whose batch is complete, the milestone responses.
Counts below the k-anonymity floor stay masked.

**Drop true retention.** True retention is removed; the metric had no
reliable count path under the count-only rule.

**Follow-up.** Unattributed share links on participant cards are deferred.
Card-level attribution needs a separate contract.

# Amendment (2026-12-11)

**Joined means one batch.** A new milestone `study-joined` (system
`FhirSystems.researchMilestone`) goes on the response that completes a
participant's first batch in the study. "Joined" now means "completed at
least one batch". This replaces the earlier "CollectiveGoal keeps
ResearchSubject" rule; that paragraph is dropped.

**One count path for everyone.** `useStudyParticipantCount` keeps its name
but counts `study-joined` responses through `studyJoinedCountPath`. The
researcher study card, the manage timeline and the dashboard total use the
same count, so guests, patients and researchers read one number.

**Guests see the goal everywhere.** Guests cannot read `ResearchSubject`,
but `QuestionnaireResponse` `_summary=count` is public. CollectiveGoal
therefore renders for guests on the report, the home given panel and the
study side facts.

**Caveats.** There is no backfill: responses written before the milestone
existed are not counted. A guest who later registers may be counted twice,
because the claim creates a new participant while the guest response keeps
its milestone.

# Impact

- Researcher numbers match what the BFF permits and are consistent across
  home, cards and the manage page.
- New writes carry the tags; older responses without tags are not counted.
  Historical backfill is out of scope.
- Guests, patients and researchers all read the same joined count.
- True retention disappears from the researcher surfaces.
- Unattributed share links remain a known gap until the follow-up lands.
