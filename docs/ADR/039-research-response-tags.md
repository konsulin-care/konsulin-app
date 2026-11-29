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
`principalinvestigator`. This narrows studies and subjects to the logged-in
researcher.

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
counts participants whose batch is complete — the milestone responses.
Counts below the k-anonymity floor stay masked.

**Drop true retention.** True retention is removed; the metric had no
reliable count path under the count-only rule.

**CollectiveGoal keeps ResearchSubject.** The participant-facing "joined"
goal still uses `useStudyParticipantCount` over `ResearchSubject`.
`useBatchParticipantCount` is removed.

**Follow-up.** Unattributed share links on participant cards are deferred.
Card-level attribution needs a separate contract.

# Impact

- Researcher numbers match what the BFF permits and are consistent across
  home, cards and the manage page.
- New writes carry the tags; older responses without tags are not counted
  by the researcher views. Historical backfill is out of scope.
- Participant-facing counts are unchanged, so CollectiveGoal and study
  cards keep working.
- True retention disappears from the researcher surfaces.
- Unattributed share links remain a known gap until the follow-up lands.
