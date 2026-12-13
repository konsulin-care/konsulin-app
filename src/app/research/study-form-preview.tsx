'use client';

import { getBackItems, studyKind, timeNeeded } from '@/app/study/study-facts';
import type { OverviewQuestionnaire } from '@/app/study/study-overview';
import StudyProfileView, {
  type StudyProfileViewModel
} from '@/app/study/study-profile-view';
import type { EthicsCode } from '@/app/study/study-run-by';
import { getAPI } from '@/services/api';
import { fetchDirectory } from '@/services/api/directory';
import type { ResearchBatch } from '@/utils/fhir/research';
import {
  collaboratorNames,
  hydrateStudyParties,
  studyPartyReferences,
  type StudyPartyDirectory
} from '@/utils/fhir/study-party-names';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import type { ResearchStudy } from 'fhir/r4';
import type { Control } from 'react-hook-form';
import { useWatch } from 'react-hook-form';
import { GoalProgress } from './goal-progress';
import {
  isPendingOrganizationId,
  type PendingOrganization
} from './pending-organization';
import { pickCurrentBatch } from './preview-current-batch';
import type { QuestionnaireOption } from './shared';
import {
  applyStudyParties,
  type StudyPartiesFormValues
} from './study-parties-schema';

/** One batch of the researcher form, with its draft dates. */
export interface StudyFormPreviewBatch {
  startDate: string;
  endDate: string;
  questionnaireIds: string[];
}

/** Draft values the preview reads from the live form. */
export interface StudyFormPreviewValues {
  title?: string;
  description?: string;
  researchQuestion?: string;
  /** Additional research questions of the draft field array. */
  extraQuestions?: { value: string }[];
  whoCanJoin?: string;
  ethicsStatus?: EthicsCode;
  ethicsReference?: string;
  sharesFindings?: boolean;
  contactEmail?: string;
  targetParticipants?: number;
  sponsorOrganizationId?: string;
  collaboratorRoleIds?: string[];
  collaboratorOrganizationIds?: string[];
  newOrganizations?: PendingOrganization[];
  batches?: StudyFormPreviewBatch[];
}

/** Props of the researcher form preview. */
export interface StudyFormPreviewProps {
  /** Live form control of the researcher study form. */
  control?: Control<StudyFormPreviewValues>;
  organizationName?: string;
  leadName?: string;
  durations?: Record<string, number | undefined>;
  questionnaireOptions?: QuestionnaireOption[];
}

/** The draft study used to read stored party references. */
const DRAFT_STUDY: ResearchStudy = {
  resourceType: 'ResearchStudy',
  status: 'active'
};

/** Directory used before the lookup resolves and when it is skipped. */
const EMPTY_DIRECTORY: StudyPartyDirectory = new Map();

/**
 * Today's local date, the reference for picking the current batch.
 * @returns the local calendar date as yyyy-mm-dd
 */
function today(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

/**
 * Converts draft form batches to the study facts shape.
 * @param batches - draft batches with startDate/endDate fields
 * @returns batches shaped like stored ResearchStudy batches
 */
function toResearchBatches(
  batches: StudyFormPreviewBatch[] | undefined
): ResearchBatch[] {
  return (batches ?? []).map((batch, index) => ({
    id: `batch-${index}`,
    start: batch.startDate,
    end: batch.endDate,
    questionnaireIds: batch.questionnaireIds
  }));
}

/**
 * Questionnaire titles of the draft, resolved from the picker options.
 * @param batch - current batch of the draft, if any
 * @param options - questionnaire picker options
 * @param durations - per-questionnaire minutes of the draft
 * @returns one entry per selected questionnaire id, in batch order
 */
function questionnaireTitles(
  batch: ResearchBatch | undefined,
  options: QuestionnaireOption[],
  durations: Record<string, number | undefined>
): OverviewQuestionnaire[] {
  const titleByCode = new Map(options.map(o => [o.code, o.name]));
  const seen = new Set<string>();
  const entries: OverviewQuestionnaire[] = [];
  for (const id of batch?.questionnaireIds ?? []) {
    if (seen.has(id)) continue;
    seen.add(id);
    entries.push({
      id,
      title: titleByCode.get(id) ?? id,
      minutes: durations[id]
    });
  }
  return entries;
}

/**
 * Draft study with the stored parties applied, pending ids left out.
 * @param values - live form values
 * @returns a ResearchStudy carrying only stored party references
 */
function draftStudy(values: StudyFormPreviewValues): ResearchStudy {
  const sponsor = values.sponsorOrganizationId;
  const partyValues: StudyPartiesFormValues = {
    principalInvestigatorRoleId: '',
    contactEmail: values.contactEmail ?? '',
    sponsorOrganizationId:
      sponsor && !isPendingOrganizationId(sponsor) ? sponsor : undefined,
    collaboratorRoleIds: values.collaboratorRoleIds ?? [],
    collaboratorOrganizationIds: (
      values.collaboratorOrganizationIds ?? []
    ).filter(id => !isPendingOrganizationId(id)),
    newOrganizations: []
  };
  return applyStudyParties(DRAFT_STUDY, partyValues);
}

/**
 * Display name of a pending organization key.
 * @param id - form id of the organization
 * @param pending - pending organizations of the form
 * @returns the pending name, or undefined for a stored id
 */
function pendingName(
  id: string | undefined,
  pending: PendingOrganization[]
): string | undefined {
  if (!id || !isPendingOrganizationId(id)) return undefined;
  return pending.find(entry => entry.key === id)?.name;
}

/**
 * Collaborator names of the draft, split into organizations and researchers.
 * @param values - live form values
 * @param directory - resolved stored parties
 * @param pending - pending organizations of the form
 * @returns display names per kind in selection order, unresolved ids skipped
 */
function collaboratorList(
  values: StudyFormPreviewValues,
  directory: StudyPartyDirectory,
  pending: PendingOrganization[]
): { organizations: string[]; researchers: string[] } {
  const namesByReference = new Map(
    collaboratorNames(draftStudy(values), directory).map(entry => [
      entry.reference,
      entry.name
    ])
  );
  const organizations: string[] = [];
  const researchers: string[] = [];
  for (const id of values.collaboratorOrganizationIds ?? []) {
    const name =
      pendingName(id, pending) ?? namesByReference.get(`Organization/${id}`);
    if (name) organizations.push(name);
  }
  for (const id of values.collaboratorRoleIds ?? []) {
    const name = namesByReference.get(`PractitionerRole/${id}`);
    if (name) researchers.push(name);
  }
  return { organizations, researchers };
}

/**
 * Research group name of the draft: the selected sponsor, else the fallback.
 * @param values - live form values
 * @param directory - resolved stored parties
 * @param pending - pending organizations of the form
 * @param fallback - organization name of the signed-in researcher
 * @returns the sponsor display name or the fallback
 */
function groupName(
  values: StudyFormPreviewValues,
  directory: StudyPartyDirectory,
  pending: PendingOrganization[],
  fallback: string
): string {
  const sponsor = values.sponsorOrganizationId;
  const pendingGroup = pendingName(sponsor, pending);
  if (pendingGroup) return pendingGroup;
  if (!sponsor) return fallback;
  const resolved = hydrateStudyParties(draftStudy(values), directory).sponsor
    ?.display;
  return resolved ?? fallback;
}

/**
 * Resolves the stored party names of the draft through the directory.
 * @param values - live form values
 * @returns the directory, empty while loading or when nothing is stored
 */
function useDraftDirectory(
  values: StudyFormPreviewValues
): StudyPartyDirectory {
  const queryClient = useQueryClient();
  const references = studyPartyReferences([draftStudy(values)]);
  const { data } = useQuery<StudyPartyDirectory>({
    queryKey: ['study-form-preview-parties', references],
    enabled: references.length > 0,
    queryFn: async () => {
      const API = await getAPI();
      return fetchDirectory(queryClient, API, references);
    }
  });
  return data && typeof data.get === 'function' ? data : EMPTY_DIRECTORY;
}

/**
 * Builds the participant-facing profile from the live form values.
 * @param values - live form values
 * @param props - form props carrying names, durations and options
 * @param directory - resolved stored parties
 * @param pending - pending organizations of the form
 * @returns the study profile view model
 */
function buildProfile(
  values: StudyFormPreviewValues,
  props: StudyFormPreviewProps,
  directory: StudyPartyDirectory,
  pending: PendingOrganization[]
): StudyProfileViewModel {
  const batches = toResearchBatches(values.batches);
  const pick = pickCurrentBatch(batches, today());
  const currentBatch = pick?.batch;
  const answerBatch =
    pick && batches.length > 1
      ? { index: pick.index + 1, total: batches.length }
      : undefined;
  const collaborators = collaboratorList(values, directory, pending);
  return {
    title: values.title,
    question: values.researchQuestion,
    extraQuestions: (values.extraQuestions ?? [])
      .map(entry => entry.value.trim())
      .filter(value => value.length > 0),
    description: values.description,
    group: groupName(values, directory, pending, props.organizationName ?? ''),
    lead: props.leadName,
    minutes: currentBatch && timeNeeded(currentBatch, props.durations ?? {}),
    kind: currentBatch ? studyKind({ batches, currentBatch }) : undefined,
    answerBatch,
    whoCanJoin: values.whoCanJoin,
    batches: batches.map(batch => ({ start: batch.start, end: batch.end })),
    questionnaires: questionnaireTitles(
      currentBatch,
      props.questionnaireOptions ?? [],
      props.durations ?? {}
    ),
    getBack: getBackItems(
      { batches, currentBatch },
      { sharesFindings: values.sharesFindings ?? false }
    ),
    collaborators: collaborators.researchers,
    organizationCollaborators: collaborators.organizations,
    ethics: values.ethicsStatus ?? 'applying',
    ethicsReference: values.ethicsReference,
    contactEmail: values.contactEmail
  };
}

/**
 * Preview body: watches the live form and renders the shared study view.
 * @param props - live form control, names, durations and questionnaire options
 * @returns the shared study profile view with the draft goal slot
 */
function PreviewBody(
  props: Readonly<
    StudyFormPreviewProps & { control: Control<StudyFormPreviewValues> }
  >
) {
  const values = useWatch({
    control: props.control
  }) as StudyFormPreviewValues;
  const directory = useDraftDirectory(values);
  const pending = values.newOrganizations ?? [];
  const profile = buildProfile(values, props, directory, pending);
  const target = values.targetParticipants;
  const goal = target ? <GoalProgress count={0} target={target} /> : undefined;
  return (
    <StudyProfileView
      profile={profile}
      mode='preview'
      headingLevel='h3'
      goal={goal}
    />
  );
}
/**
 * Researcher form preview of what participants will see.
 * @param props - live form control, names, durations and questionnaire options
 * @returns the preview section, or null before the form control is passed
 */
export default function StudyFormPreview(
  props: Readonly<StudyFormPreviewProps>
) {
  if (!props.control) return null;
  return <PreviewBody {...props} control={props.control} />;
}
