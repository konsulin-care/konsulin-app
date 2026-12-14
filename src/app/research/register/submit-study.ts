import { postStudyTransaction } from '@/app/research/organization-transaction';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { ApiClient } from '@/services/api';
import { setResearchTarget } from '@/utils/fhir/research-target';
import { applyStudyProfile } from '@/utils/fhir/study-profile';
import type { BundleEntry, PlanDefinition, ResearchStudy } from 'fhir/r4';
import type { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import { uniqueIds } from '../questionnaire-pool';
import { applyStudyParties } from '../study-parties-schema';
import type { FormData } from './research-form';

/** Parameters for posting a new research study. */
export interface SubmitStudyOptions {
  data: FormData;
  storageKey: string;
  router: ReturnType<typeof useRouter>;
  tToast: (key: string) => string;
  /** Receives the stored party ids before the write, so a retry reuses them. */
  onPartiesResolved?: (values: StudyPartiesFormValues) => void;
}

/** PlanDefinition transaction entries with their urn:uuid references. */
interface PlanEntries {
  /** POST entries for every batch, in batch order. */
  entries: Array<BundleEntry<PlanDefinition>>;
  /** Protocol references pointing at the urn:uuid fullUrls. */
  protocol: NonNullable<ResearchStudy['protocol']>;
}

/**
 * Build one PlanDefinition POST entry per batch, keeping batch order.
 * @param batches - batch form data
 * @returns the plan entries and the protocol references for the study
 */
function buildPlanEntries(batches: FormData['batches']): PlanEntries {
  const entries = batches.map<BundleEntry<PlanDefinition>>((batch, index) => {
    const tempId = crypto.randomUUID();
    return {
      fullUrl: `urn:uuid:${tempId}`,
      resource: {
        resourceType: 'PlanDefinition',
        title: `Batch ${index + 1}`,
        status: 'active',
        effectivePeriod: { start: batch.startDate, end: batch.endDate },
        action: uniqueIds(batch.questionnaireIds).map(qId => ({
          definitionCanonical: `Questionnaire/${qId}`
        }))
      },
      request: { method: 'POST', url: 'PlanDefinition' }
    };
  });
  return {
    entries,
    protocol: entries.flatMap(entry =>
      entry.fullUrl ? [{ reference: entry.fullUrl }] : []
    )
  };
}

/**
 * Build the ResearchStudy resource for the submitted form.
 * @param data - form values
 * @param protocol - protocol references to the plan urn:uuids
 * @returns the ResearchStudy, with the target extension when a target is set
 */
function buildStudy(
  data: FormData,
  protocol: NonNullable<ResearchStudy['protocol']>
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
    protocol,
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
 * @param parties - party values with pending organizations resolved
 * @returns the study with profile and parties applied
 */
function applyFormProfile(
  study: ResearchStudy,
  data: FormData,
  parties: StudyPartiesFormValues
): ResearchStudy {
  const profiled = applyStudyProfile(study, {
    question: data.researchQuestion ?? '',
    extraQuestions: data.extraQuestions?.map(q => q.value),
    whoCanJoin: data.whoCanJoin?.trim() || undefined,
    ethics: data.ethicsStatus ?? 'applying',
    ethicsReference: data.ethicsReference?.trim() || undefined,
    sharesFindings: data.sharesFindings ?? false
  });
  return applyStudyParties(profiled, parties);
}

/**
 * Build the study party values, including pending organizations.
 * @param data - form values
 * @returns the party values passed to the transaction resolver
 */
function buildParties(data: FormData): StudyPartiesFormValues {
  return {
    principalInvestigatorRoleId: data.principalInvestigatorRoleId ?? '',
    contactEmail: data.contactEmail ?? '',
    sponsorOrganizationId: data.sponsorOrganizationId,
    collaboratorRoleIds: data.collaboratorRoleIds ?? [],
    collaboratorOrganizationIds: data.collaboratorOrganizationIds ?? [],
    newOrganizations: data.newOrganizations ?? []
  };
}

/**
 * POST a new research study as one FHIR transaction.
 *
 * PlanDefinitions and the ResearchStudy are POSTed with urn:uuid fullUrls so
 * the study protocol can reference the plans. Pending organizations are
 * stored through the backend first by `postStudyTransaction`, which reports
 * the stored ids through `onPartiesResolved` before the write.
 *
 * @param options - form data, router and toast translator
 * @param client - optional API client
 * @returns nothing; clears the draft, toasts success and routes home
 */
export const submitStudy = async (
  options: SubmitStudyOptions,
  client?: ApiClient
) => {
  const { data, storageKey, router, tToast, onPartiesResolved } = options;

  await postStudyTransaction(
    buildParties(data),
    resolved => {
      const { entries, protocol } = buildPlanEntries(data.batches);
      const study = applyFormProfile(
        buildStudy(data, protocol),
        data,
        resolved
      );
      const studyEntry: BundleEntry<ResearchStudy> = {
        resource: study,
        request: { method: 'POST', url: 'ResearchStudy' }
      };
      return [...entries, studyEntry];
    },
    onPartiesResolved,
    client
  );

  localStorage.removeItem(storageKey);
  toast.success(tToast('research_create_success'));
  router.push('/');
};
