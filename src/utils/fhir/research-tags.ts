import type { Coding, Meta } from 'fhir/r4';
import { FhirSystems } from './extensions';

/** Milestone code marking the response that completed a participant's batch. */
export const BATCH_COMPLETE_CODE = 'batch-complete';

/** Milestone code marking the response that completed a participant's first batch. */
export const STUDY_JOINED_CODE = 'study-joined';

/** Input for buildResearchTags. */
export interface ResearchTagInput {
  studyId: string;
  batchId: string;
  /** Whether this response first completes the participant's batch. */
  completesBatch: boolean;
  /** True when this response completes the participant's first batch in the study. */
  joinsStudy?: boolean;
  /** Organization id that recruited the participant, when known. */
  recruitedByOrganizationId?: string;
}

/** Research code systems whose codings withResearchTags replaces. */
const RESEARCH_SYSTEMS: ReadonlySet<string> = new Set([
  FhirSystems.researchStudy,
  FhirSystems.researchBatch,
  FhirSystems.researchMilestone,
  FhirSystems.researchRecruitedByOrganization
]);

/**
 * Builds the meta.tag codings for a research QuestionnaireResponse.
 *
 * Always returns the study and batch codings; the batch-complete milestone
 * coding is added only when the response completes the participant's batch,
 * and the study-joined milestone coding only when it completes the first one.
 * The recruited-by-organization coding is added only when an organization id
 * is given.
 *
 * @param input - Study id, batch id, batch completion and first-batch flags,
 * plus the optional recruiting organization id.
 * @returns The research codings to attach to the response's meta.tag.
 */
export function buildResearchTags({
  studyId,
  batchId,
  completesBatch,
  joinsStudy = false,
  recruitedByOrganizationId
}: ResearchTagInput): Coding[] {
  const tags: Coding[] = [
    { system: FhirSystems.researchStudy, code: studyId },
    { system: FhirSystems.researchBatch, code: batchId }
  ];
  if (completesBatch) {
    tags.push({
      system: FhirSystems.researchMilestone,
      code: BATCH_COMPLETE_CODE
    });
  }
  if (joinsStudy) {
    tags.push({
      system: FhirSystems.researchMilestone,
      code: STUDY_JOINED_CODE
    });
  }
  if (recruitedByOrganizationId) {
    tags.push({
      system: FhirSystems.researchRecruitedByOrganization,
      code: recruitedByOrganizationId
    });
  }
  return tags;
}

/**
 * Replaces the research codings on a resource's meta.tag.
 *
 * Drops any existing codings of the study, batch, milestone and
 * recruited-by-organization systems while
 * keeping every unrelated tag. Returns a new resource; the input is not
 * mutated.
 *
 * @param resource - FHIR resource with optional meta.
 * @param tags - Research codings to place on the resource.
 * @returns A new resource with the research codings applied.
 */
export function withResearchTags<T extends { meta?: Meta }>(
  resource: T,
  tags: Coding[]
): T {
  const others =
    resource.meta?.tag?.filter(
      tag => tag.system === undefined || !RESEARCH_SYSTEMS.has(tag.system)
    ) ?? [];
  return { ...resource, meta: { ...resource.meta, tag: [...others, ...tags] } };
}
