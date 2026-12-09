import type { Coding, QuestionnaireResponse } from 'fhir/r4';
import { describe, expect, it } from 'vitest';
import { FhirSystems } from '../extensions';
import {
  BATCH_COMPLETE_CODE,
  buildResearchTags,
  STUDY_JOINED_CODE,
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

  it('adds the study-joined milestone only when joinsStudy is true', () => {
    const withoutJoin = buildResearchTags({
      studyId,
      batchId,
      completesBatch: true,
      joinsStudy: false
    });
    const absentJoin = buildResearchTags({
      studyId,
      batchId,
      completesBatch: true
    });
    const withJoin = buildResearchTags({
      studyId,
      batchId,
      completesBatch: true,
      joinsStudy: true
    });

    expect(
      withoutJoin.some(
        tag =>
          tag.system === FhirSystems.researchMilestone &&
          tag.code === STUDY_JOINED_CODE
      )
    ).toBe(false);
    expect(
      absentJoin.some(
        tag =>
          tag.system === FhirSystems.researchMilestone &&
          tag.code === STUDY_JOINED_CODE
      )
    ).toBe(false);
    expect(withJoin).toContainEqual({
      system: FhirSystems.researchMilestone,
      code: STUDY_JOINED_CODE
    });
    expect(STUDY_JOINED_CODE).toBe('study-joined');
  });

  it('carries both milestone codings for a first batch completion', () => {
    const tags = buildResearchTags({
      studyId,
      batchId,
      completesBatch: true,
      joinsStudy: true
    });

    expect(tags).toEqual([
      { system: FhirSystems.researchStudy, code: studyId },
      { system: FhirSystems.researchBatch, code: batchId },
      { system: FhirSystems.researchMilestone, code: BATCH_COMPLETE_CODE },
      { system: FhirSystems.researchMilestone, code: STUDY_JOINED_CODE }
    ]);
  });

  it('adds the recruited-by-organization coding only when an organization id is given', () => {
    const withoutOrg = buildResearchTags({
      studyId,
      batchId,
      completesBatch: false
    });
    const withOrg = buildResearchTags({
      studyId,
      batchId,
      completesBatch: false,
      recruitedByOrganizationId: 'org-1'
    });

    expect(
      withoutOrg.some(
        tag => tag.system === FhirSystems.researchRecruitedByOrganization
      )
    ).toBe(false);
    expect(withOrg).toContainEqual({
      system: FhirSystems.researchRecruitedByOrganization,
      code: 'org-1'
    });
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

  it('replaces an existing recruited-by-organization coding', () => {
    const response: QuestionnaireResponse = {
      resourceType: 'QuestionnaireResponse',
      status: 'completed',
      meta: {
        tag: [
          unrelated,
          {
            system: FhirSystems.researchRecruitedByOrganization,
            code: 'old-org'
          }
        ]
      }
    };

    const tags = buildResearchTags({
      studyId,
      batchId,
      completesBatch: false,
      recruitedByOrganizationId: 'org-1'
    });
    const result = withResearchTags(response, tags);

    expect(result.meta?.tag).toEqual([unrelated, ...tags]);
    expect(
      result.meta?.tag?.filter(
        tag => tag.system === FhirSystems.researchRecruitedByOrganization
      )
    ).toEqual([
      { system: FhirSystems.researchRecruitedByOrganization, code: 'org-1' }
    ]);
  });
});
