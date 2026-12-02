'use client';

import { useTranslations } from '@/i18n';
import { getQuestionnaireDuration } from '@/utils/fhir/service-duration';
import type { Questionnaire, QuestionnaireItem } from 'fhir/r4';

interface AssessmentAboutPanelProps {
  readonly questionnaire: Questionnaire;
  readonly isGuest: boolean;
}

/** Item types that group or decorate content rather than ask a question. */
const NON_QUESTION_TYPES = new Set<string>(['group', 'display']);

/**
 * Count answerable questions in a questionnaire item tree.
 *
 * Recurses into nested items, skipping containers ('group', 'display') and
 * read-only items (scores, computed values).
 *
 * @param items - Questionnaire items to inspect.
 * @returns The number of answerable questions.
 */
function countQuestions(items?: QuestionnaireItem[]): number {
  if (!items) return 0;
  let total = 0;
  for (const item of items) {
    const isQuestion =
      !NON_QUESTION_TYPES.has(item.type) && item.readOnly !== true;
    total += (isQuestion ? 1 : 0) + countQuestions(item.item);
  }
  return total;
}

/**
 * Side panel summarizing a questionnaire before the respondent starts.
 *
 * Shows the description, answerable question count, estimated duration when
 * known, a screening disclaimer, and a guest-specific note.
 *
 * @param props - Component props.
 * @param props.questionnaire - Questionnaire being described.
 * @param props.isGuest - Whether the respondent is an unauthenticated guest.
 * @returns The rendered aside panel.
 */
export default function AssessmentAboutPanel({
  questionnaire,
  isGuest
}: AssessmentAboutPanelProps) {
  const t = useTranslations('assessment');
  const questionCount = countQuestions(questionnaire.item);
  const duration = getQuestionnaireDuration(questionnaire);

  return (
    <aside
      className='bg-card flex flex-col gap-3 rounded-lg border p-4'
      data-testid='assessment-about-panel'
    >
      <h2 className='text-base font-semibold'>{t('about.title')}</h2>
      {questionnaire.description ? (
        <p className='text-muted-foreground text-sm'>
          {questionnaire.description}
        </p>
      ) : null}
      <p className='text-muted-foreground text-sm'>
        {t('about.questions', { count: questionCount })}
      </p>
      {duration === null ? null : (
        <p className='text-muted-foreground text-sm'>
          {t('about.minutes', { minutes: duration })}
        </p>
      )}
      <p className='text-muted-foreground text-sm'>{t('about.screening')}</p>
      {isGuest ? (
        <p className='text-muted-foreground text-sm'>{t('about.guest_note')}</p>
      ) : null}
    </aside>
  );
}
