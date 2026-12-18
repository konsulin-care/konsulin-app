'use client';

import { useTranslations } from '@/i18n';
import { countQuestions } from '@/utils/fhir/questionnaire-count';
import { getQuestionnaireDuration } from '@/utils/fhir/service-duration';
import type { Questionnaire } from 'fhir/r4';

interface AssessmentAboutPanelProps {
  readonly questionnaire: Questionnaire;
  readonly isGuest: boolean;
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
      className='bg-card hidden flex-col gap-3 rounded-lg border p-4 lg:flex'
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
