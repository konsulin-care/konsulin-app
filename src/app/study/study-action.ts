import type { StudyProgress } from '@/utils/fhir/research';

/** Primary action the study page offers for the current viewer. */
export type StudyActionKind =
  'join' | 'pending' | 'start' | 'continue' | 'report' | 'idle';

/** Resolved study action, optionally naming the target questionnaire. */
export interface StudyAction {
  kind: StudyActionKind;
  questionnaireId?: string;
}

/** Inputs the study page passes to the action resolver. */
export interface StudyActionInput {
  /** Whether the viewer already consented to the study. */
  consented: boolean;
  /** Computed progress for the study, or null/undefined while unresolved. */
  progress: StudyProgress | null | undefined;
  /** Whether an unsubmitted local draft exists for the first uncompleted questionnaire. */
  hasDraft: boolean;
}

/**
 * Resolves the study page action from consent, progress, and draft state.
 *
 * Rules apply in order: join when not consented, pending while progress is
 * unresolved, report when the current batch is complete, idle when there is no
 * current batch or no remaining questionnaire, continue when something was
 * already done or a draft exists, otherwise start.
 *
 * @param input - Consent flag, study progress, and local draft flag.
 * @returns The resolved action, with the target questionnaire id when applicable.
 */
export function resolveStudyAction(input: StudyActionInput): StudyAction {
  const { consented, progress, hasDraft } = input;
  if (!consented) return { kind: 'join' };
  if (progress === null || progress === undefined) return { kind: 'pending' };
  if (progress.isComplete) return { kind: 'report' };

  const questionnaireId = progress.firstUncompletedQuestionnaireId;
  if (!progress.currentBatch || !questionnaireId) return { kind: 'idle' };

  if (progress.completedCount > 0 || hasDraft) {
    return { kind: 'continue', questionnaireId };
  }
  return { kind: 'start', questionnaireId };
}
