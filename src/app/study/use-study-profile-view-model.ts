import { useTranslations } from '@/i18n';
import {
  useQuestionnaireTitles,
  type QuestionnaireInfo
} from '@/services/api/questionnaire-info';
import { useStudyCollaboratorNames } from '@/services/api/study-parties';
import type { ResearchBatch, StudyProgress } from '@/utils/fhir/research';
import type { StudyCollaboratorName } from '@/utils/fhir/study-party-names';
import { readStudyProfile } from '@/utils/fhir/study-profile';
import { getBackItems, studyKind, timeNeeded } from './study-facts';
import type { OverviewQuestionnaire } from './study-overview';
import type { StudyProfileViewModel } from './study-profile-view';

const EMPTY_COLLABORATORS: StudyCollaboratorName[] = [];

/** Translator of the research namespace, as returned by useTranslations. */
type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string;

/** What a participant answers now and how long it takes. */
export interface AnswerPlan {
  /** Questionnaires of the batch the participant answers now. */
  questionnaires: OverviewQuestionnaire[];
  /** Total minutes for that batch, or undefined when a duration is unknown. */
  minutes?: number;
  /** 1-based position of that batch, only set for multi-batch studies. */
  answerBatch?: { index: number; total: number };
}

/**
 * Picks the batch a participant answers today.
 * @param progress - study progress with batches
 * @returns the open batch, or the first batch as a fallback
 */
function answerBatchOf(
  progress: Pick<StudyProgress, 'batches' | 'currentBatch'>
): ResearchBatch | undefined {
  return progress.currentBatch ?? progress.batches[0];
}

/**
 * Builds the participant answer plan from the current batch only.
 *
 * Each entry carries the resolved title and duration minutes; the total and
 * the 1-based batch position are derived from the same batch.
 *
 * @param progress - study progress with batches and the open batch
 * @param titles - resolved questionnaire info by id, may be undefined
 * @returns the questionnaires, total minutes and batch position to answer
 */
export function buildAnswerPlan(
  progress: Pick<StudyProgress, 'batches' | 'currentBatch'>,
  titles: ReadonlyMap<string, QuestionnaireInfo> | undefined
): AnswerPlan {
  const batch = answerBatchOf(progress);
  if (!batch) return { questionnaires: [] };

  const durations: Record<string, number | undefined> = {};
  const questionnaires: OverviewQuestionnaire[] = [];
  for (const id of batch.questionnaireIds) {
    const info = titles?.get(id);
    durations[id] = info?.durationMinutes ?? undefined;
    questionnaires.push({
      id,
      title: info?.title ?? id,
      minutes: durations[id]
    });
  }

  const total = progress.batches.length;
  const index = progress.batches.findIndex(entry => entry.id === batch.id);
  return {
    questionnaires,
    minutes: timeNeeded(batch, durations),
    answerBatch:
      total > 1 && index !== -1 ? { index: index + 1, total } : undefined
  };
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
 * Names of the collaborators of one kind, unresolved names replaced.
 * @param collaborators - resolved collaborator names with their kind
 * @param kind - organization or researcher
 * @param t - research translator for the unknown-party label
 * @returns the display names in collaborator order
 */
function collaboratorsList(
  collaborators: StudyCollaboratorName[],
  kind: StudyCollaboratorName['kind'],
  t: Translate
): string[] {
  return collaborators
    .filter(collaborator => collaborator.kind === kind)
    .map(collaborator => collaborator.name ?? t('study.unknown_party'));
}

/**
 * Lists the questionnaire ids of the batch a participant answers now.
 * @param progress - study progress with batches
 * @returns unique questionnaire ids in batch order
 */
function answerQuestionnaireIds(
  progress: Pick<StudyProgress, 'batches' | 'currentBatch'>
): string[] {
  const batch = answerBatchOf(progress);
  return [...new Set(batch?.questionnaireIds)];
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
  const { data: titles } = useQuestionnaireTitles(
    answerQuestionnaireIds(progress)
  );
  const { data: collaborators = EMPTY_COLLABORATORS } =
    useStudyCollaboratorNames(progress.study);
  const profile = readStudyProfile(progress.study, konsulinOrgId);
  const plan = buildAnswerPlan(progress, titles);

  return {
    title: progress.study.title,
    question: profile.question,
    extraQuestions: profile.extraQuestions,
    description: progress.study.description,
    group: profile.groupName,
    lead: profile.leadName,
    minutes: plan.minutes,
    kind: studyKind(progress),
    answerBatch: plan.answerBatch,
    whoCanJoin: profile.whoCanJoin,
    batches: progress.batches.map(entry => ({
      start: entry.start,
      end: entry.end
    })),
    questionnaires: plan.questionnaires,
    getBack: getBackItems(progress, profile),
    collaborators: collaboratorsList(collaborators, 'researcher', t),
    organizationCollaborators: collaboratorsList(
      collaborators,
      'organization',
      t
    ),
    ethics: profile.ethics,
    ethicsReference: profile.ethicsReference,
    contactEmail: contactEmailOf(progress)
  };
}
