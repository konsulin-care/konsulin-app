import { extractQuestionnaireId } from '@/utils/fhir/research';
import { getResearchTarget } from '@/utils/fhir/research-target';
import { format } from 'date-fns';
import type { PlanDefinition, ResearchStudy } from 'fhir/r4';
import { z } from 'zod';
import { schema } from '../register/research-form';
import type { QuestionnaireOption } from '../shared';
import {
  metadataFromStudy,
  studyMetadataShape
} from '../study-metadata-schema';
import { partiesFromStudy, studyPartiesShape } from '../study-parties-schema';

/**
 * Edit party shape: the stored principal investigator is pinned by the
 * backend and legacy studies have none, so the role id stays optional.
 */
const editPartiesShape = studyPartiesShape.extend({
  principalInvestigatorRoleId: z.string().optional()
});

/** Edit schema: the shared study fields plus metadata and party keys. */
export const editSchema = schema
  .extend(studyMetadataShape.shape)
  .extend(editPartiesShape.shape);

/** Form values of the edit research form. */
export type FormData = z.infer<typeof schema>;

/** Edit form steps. */
export type Page = 'title' | 'questionnaire' | 'batch';

const VALID_PAGES = new Set<Page>(['title', 'questionnaire', 'batch']);

/**
 * Resolve the current page from the raw query parameter.
 * @param rawPage - the `page` query value, possibly null or invalid
 * @returns a known page, falling back to the title step
 */
export function resolvePage(rawPage: string | null): Page {
  return VALID_PAGES.has(rawPage as Page) ? (rawPage as Page) : 'title';
}

/**
 * Check whether the URL points at a step the study cannot show.
 * @param page - the resolved page
 * @param title - the live study title
 * @returns true when the form must redirect to the title step
 */
export function isWrongDeepLink(
  page: Page,
  title: string | undefined
): boolean {
  return page !== 'title' && !title;
}

/**
 * Pick the page to render while a deep link redirect is pending.
 * @param page - the resolved page
 * @param shouldRedirect - whether the form is redirecting
 * @returns the page to render
 */
export function visiblePage(page: Page, shouldRedirect: boolean): Page {
  return shouldRedirect ? 'title' : page;
}

/**
 * Map questionnaire options to the preview duration lookup.
 * @param options - questionnaire options with their optional durations
 * @returns minutes by questionnaire id
 */
export function durationsFrom(
  options: QuestionnaireOption[]
): Record<string, number | undefined> {
  return Object.fromEntries(
    options.map((option): [string, number | undefined] => [
      option.code,
      option.duration ?? undefined
    ])
  );
}

/**
 * Extract the last path segment from a FHIR reference string.
 * @param ref - FHIR reference such as `PlanDefinition/plan-1`
 * @returns the id, or null when the reference is missing
 */
export function extractIdFromReference(ref?: string): string | null {
  if (!ref) return null;
  const parts = ref.split('/').filter(Boolean);
  return parts.at(-1) ?? null;
}

/**
 * Convert a ResearchStudy into form-ready defaults, including metadata.
 * @param study - the stored ResearchStudy
 * @param planDefinitions - the study PlanDefinitions in protocol order
 * @returns default values for the edit form
 */
export function mapToFormData(
  study: ResearchStudy,
  planDefinitions: PlanDefinition[]
): FormData {
  const metadata = metadataFromStudy(study);
  return {
    title: study.title ?? '',
    description: study.description ?? '',
    targetParticipants: getResearchTarget(study) ?? undefined,
    researchQuestion: metadata.researchQuestion,
    // Stored questions map to plain rows; the branded output type only guards
    // react-hook-form's field array typing and carries no runtime effect.
    extraQuestions: metadata.extraQuestions as FormData['extraQuestions'],
    whoCanJoin: metadata.whoCanJoin,
    ethicsStatus: metadata.ethicsStatus,
    ethicsReference: metadata.ethicsReference,
    sharesFindings: metadata.sharesFindings ?? false,
    ...partiesFromStudy(study),
    newOrganizations: [],
    batches: planDefinitions
      .toSorted((a, b) =>
        (a.effectivePeriod?.start ?? '').localeCompare(
          b.effectivePeriod?.start ?? ''
        )
      )
      .map(plan => ({
        startDate: plan.effectivePeriod?.start ?? '',
        endDate: plan.effectivePeriod?.end ?? '',
        questionnaireIds: (plan.action ?? [])
          .map(a => extractQuestionnaireId(a.definitionCanonical))
          .filter((id): id is string => id !== null)
      }))
  };
}

/**
 * Map study protocol references to matching plan definition IDs.
 * @param study - the stored ResearchStudy
 * @param planDefinitions - the study PlanDefinitions
 * @returns plan definition ids present in both the study and the loaded plans
 */
export function mapToPlanIds(
  study: ResearchStudy,
  planDefinitions: PlanDefinition[]
): string[] {
  const planIdMap = new Map(planDefinitions.map(p => [p.id, p.id]));
  return (study.protocol ?? [])
    .map(ref => extractIdFromReference(ref.reference))
    .filter((id): id is string => id !== null && planIdMap.has(id));
}

/**
 * Return indices of batches whose start date is in the past.
 * @param batches - the form batches
 * @returns indices of locked batches
 */
export function computeLockedBatchIndices(
  batches: FormData['batches']
): number[] {
  const today = format(new Date(), 'yyyy-MM-dd');
  return batches
    .map((batch, i) => ({ batch, i }))
    .filter(
      ({ batch }) =>
        batch.endDate < today ||
        (batch.startDate <= today && batch.endDate >= today)
    )
    .map(({ i }) => i);
}
