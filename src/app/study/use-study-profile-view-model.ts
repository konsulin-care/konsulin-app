import { useTranslations } from '@/i18n';
import { useQuestionnaireTitles } from '@/services/api/questionnaire-info';
import { useStudyCollaboratorNames } from '@/services/api/study-parties';
import type { StudyProgress } from '@/utils/fhir/research';
import type { StudyCollaboratorName } from '@/utils/fhir/study-party-names';
import { readStudyProfile } from '@/utils/fhir/study-profile';
import { getBackItems, studyKind, timeNeeded } from './study-facts';
import type { OverviewQuestionnaire } from './study-overview';
import type { StudyProfileViewModel } from './study-profile-view';

const EMPTY_COLLABORATORS: StudyCollaboratorName[] = [];

/**
 * Lists the questionnaire ids of every batch of a study, in order.
 * @param progress - study progress with batches
 * @returns unique questionnaire ids in batch order
 */
function questionnaireIdsOf(progress: StudyProgress): string[] {
  return [
    ...new Set(progress.batches.flatMap(batch => batch.questionnaireIds))
  ];
}

/**
 * Resolves an email contact of a study.
 * @param progress - study progress carrying the study resource
 * @returns the first email value, or undefined when the study has none
 */
function contactEmailOf(progress: StudyProgress): string | undefined {
  return progress.study.contact
    ?.flatMap(contact => contact.telecom ?? [])
    .find(telecom => telecom.system === 'email')?.value;
}

/**
 * Builds the shared study profile view model from study progress.
 *
 * Durations and questionnaire titles come from the questionnaire info query,
 * collaborator names from the study parties query, and the remaining facts
 * from the stored study resource.
 *
 * @param progress - study progress with batches and the study resource
 * @param konsulinOrgId - configured Konsulin organization id, may be empty
 * @returns the profile view model used by StudyProfileView
 */
export function useStudyProfileViewModel(
  progress: StudyProgress,
  konsulinOrgId: string
): StudyProfileViewModel {
  const t = useTranslations('research');
  const questionnaireIds = questionnaireIdsOf(progress);
  const { data: titles } = useQuestionnaireTitles(questionnaireIds);
  const { data: collaborators = EMPTY_COLLABORATORS } =
    useStudyCollaboratorNames(progress.study);
  const profile = readStudyProfile(progress.study, konsulinOrgId);

  const durations: Record<string, number | undefined> = {};
  const questionnaires: OverviewQuestionnaire[] = [];
  for (const id of questionnaireIds) {
    const info = titles?.get(id);
    durations[id] = info?.durationMinutes ?? undefined;
    questionnaires.push({ id, title: info?.title ?? id });
  }

  const batch = progress.currentBatch ?? progress.batches[0];
  return {
    title: progress.study.title,
    question: profile.question,
    description: progress.study.description,
    group: profile.groupName,
    lead: profile.leadName,
    minutes: batch ? timeNeeded(batch, durations) : undefined,
    kind: studyKind(progress),
    whoCanJoin: profile.whoCanJoin,
    batches: progress.batches.map(entry => ({
      start: entry.start,
      end: entry.end
    })),
    questionnaires,
    getBack: getBackItems(progress, profile),
    collaborators: collaborators.map(
      collaborator => collaborator.name ?? t('study.unknown_party')
    ),
    ethics: profile.ethics,
    ethicsReference: profile.ethicsReference,
    contactEmail: contactEmailOf(progress)
  };
}
