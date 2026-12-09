import { getAPI } from '@/services/api';
import { setResearchTarget } from '@/utils/fhir/research-target';
import { applyStudyProfile } from '@/utils/fhir/study-profile';
import type { ResearchStudy } from 'fhir/r4';
import type { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import { applyStudyParties } from '../study-parties-schema';
import type { FormData } from './research-form';

/** Parameters for posting a new research study. */
export interface SubmitStudyOptions {
  data: FormData;
  storageKey: string;
  router: ReturnType<typeof useRouter>;
  tToast: (key: string) => string;
}

/**
 * Create one PlanDefinition per batch, keeping batch order in the result.
 * @param API - API client
 * @param batches - batch form data
 * @returns PlanDefinition ids in batch order
 */
function createPlanDefinitions(
  API: Awaited<ReturnType<typeof getAPI>>,
  batches: FormData['batches']
): Promise<(string | undefined)[]> {
  return Promise.all(
    batches.map(async (batch, index) => {
      const res: { data: { id?: string } } = await API.post(
        '/fhir/PlanDefinition',
        {
          resourceType: 'PlanDefinition',
          title: `Batch ${index + 1}`,
          status: 'active',
          effectivePeriod: { start: batch.startDate, end: batch.endDate },
          action: batch.questionnaireIds.map(qId => ({
            definitionCanonical: `Questionnaire/${qId}`
          }))
        }
      );
      return res.data.id;
    })
  );
}

/**
 * Build the ResearchStudy resource for the submitted form.
 * @param data - form values
 * @param planIds - created PlanDefinition ids in batch order
 * @returns the ResearchStudy, with the target extension when a target is set
 */
function buildStudy(
  data: FormData,
  planIds: (string | undefined)[]
): ResearchStudy {
  const starts = data.batches
    .map(b => b.startDate)
    .toSorted((a, b) => a.localeCompare(b));
  const ends = data.batches
    .map(b => b.endDate)
    .toSorted((a, b) => a.localeCompare(b));

  const study: ResearchStudy = {
    resourceType: 'ResearchStudy',
    title: data.title,
    description: data.description,
    status: 'active',
    protocol: planIds
      .filter(id => id !== undefined)
      .map(id => ({ reference: `PlanDefinition/${id}` })),
    period: { start: starts[0], end: ends.at(-1) }
  };
  return data.targetParticipants === undefined
    ? study
    : setResearchTarget(study, data.targetParticipants);
}

/**
 * Apply the metadata and study parties of the form to a new study.
 * @param study - the base ResearchStudy
 * @param data - form values
 * @returns the study with profile and parties applied
 */
function applyFormProfile(study: ResearchStudy, data: FormData): ResearchStudy {
  const profiled = applyStudyProfile(study, {
    question: data.researchQuestion ?? '',
    whoCanJoin: data.whoCanJoin?.trim() || undefined,
    ethics: data.ethicsStatus ?? 'applying',
    ethicsReference: data.ethicsReference?.trim() || undefined,
    sharesFindings: data.sharesFindings ?? false
  });
  return applyStudyParties(profiled, {
    principalInvestigatorRoleId: data.principalInvestigatorRoleId ?? '',
    contactEmail: data.contactEmail ?? '',
    sponsorOrganizationId: data.sponsorOrganizationId,
    collaboratorRoleIds: data.collaboratorRoleIds ?? [],
    collaboratorOrganizationIds: data.collaboratorOrganizationIds ?? []
  });
}

/**
 * POST a new research study to the API.
 * @param API - API client
 * @param options - form data, router and toast translator
 * @returns nothing; clears the draft, toasts success and routes home
 */
export const submitStudy = async (
  API: Awaited<ReturnType<typeof getAPI>>,
  options: SubmitStudyOptions
) => {
  const { data, storageKey, router, tToast } = options;
  const planIds = await createPlanDefinitions(API, data.batches);
  const study = applyFormProfile(buildStudy(data, planIds), data);

  await API.post('/fhir/ResearchStudy', study);

  localStorage.removeItem(storageKey);
  toast.success(tToast('research_create_success'));
  router.push('/');
};
