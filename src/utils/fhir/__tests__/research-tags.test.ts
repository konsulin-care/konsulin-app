import type { Coding, QuestionnaireResponse } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirSystems } from '../extensions';
import {
  BATCH_COMPLETE_CODE,
  buildResearchTags,
  withResearchTags
} from '../research-tags';

const studyId = 'study-1';
const batchId = 'batch-1';

describe('buildResearchTags', () => {
  it('returns study and batch codings under the research systems', () => {
    const tags = buildResearchTags({
      studyId,
      batchId,
      completesBatch: false
    });

    expect(tags).toEqual([
      { system: FhirSystems.researchStudy, code: studyId },
      { system: FhirSystems.researchBatch, code: batchId }
    ]);
  });

  it('adds the research-milestone coding only when completesBatch is true', () => {
    const withoutMilestone = buildResearchTags({
      studyId,
      batchId,
      completesBatch: false
    });
    const withMilestone = buildResearchTags({
      studyId,
      batchId,
      completesBatch: true
    });

    expect(
      withoutMilestone.some(tag => tag.system === FhirSystems.researchMilestone)
    ).toBe(false);
    expect(withMilestone).toContainEqual({
      system: FhirSystems.researchMilestone,
      code: BATCH_COMPLETE_CODE
    });
    expect(BATCH_COMPLETE_CODE).toBe('batch-complete');
  });
});

describe('withResearchTags', () => {
  const unrelated: Coding = {
    system: 'http://example.com/other',
    code: 'keep-me'
  };

  it('keeps unrelated codings, replaces research codings and does not mutate the input', () => {
    const response: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse',
      status: 'completed',
      meta: {
        tag: [
          unrelated,
          { system: FhirSystems.researchStudy, code: 'old-study' },
          { system: FhirSystems.researchBatch, code: 'old-batch' },
          { system: FhirSystems.researchMilestone, code: 'old-milestone' }
        ]
      }
    };
    const originalTag = response.meta?.tag;

    const tags = buildResearchTags({ studyId, batchId, completesBatch: true });
    const result = withResearchTags(response, tags);

    expect(result.meta?.tag).toEqual([unrelated, ...tags]);
    expect(response.meta?.tag).toBe(originalTag);
    expect(response.meta?.tag).toHaveLength(4);
    expect(result).not.toBe(response);
  });
});
