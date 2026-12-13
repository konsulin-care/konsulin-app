'use client';

import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from '@/components/ui/popover';
import { useTranslations } from '@/i18n';
import {
  COMPLETION_COUNT_FLOOR,
  useStudyParticipantCount
} from '@/services/api/research-counts';
import { getResearchTarget } from '@/utils/fhir/research-target';
import type { ResearchStudy } from 'fhir/r4';
import { Info } from 'lucide-react';
import { GoalProgress } from './goal-progress';
import { ParticipantCountInfo } from './participant-count-info';

/**
 * Info button explaining the k-anonymity floor.
 * @returns The popover-wrapped info trigger.
 */
function EarlyCountInfo() {
  const t = useTranslations('research');

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type='button'
          aria-label={t('goal.about_early')}
          className='text-muted-foreground hover:text-foreground cursor-pointer'
        >
          <Info className='h-3 w-3' />
        </button>
      </PopoverTrigger>
      <PopoverContent className='text-xs'>
        {t('goal.early_reason', { floor: COMPLETION_COUNT_FLOOR })}
      </PopoverContent>
    </Popover>
  );
}

/** Props for the collective goal line of a study. */
interface CollectiveGoalProps {
  study: ResearchStudy;
  /**
   * @deprecated Guests now see the goal line too, so callers may pass this
   * flag but it no longer changes the output. It is kept optional so existing
   * call sites keep compiling.
   */
  isGuest?: boolean;
  isConsented: boolean;
}

/**
 * Renders the collective participation goal line for a study.
 *
 * The participant count query always runs, including for guests, since
 * QuestionnaireResponse count queries are public. Pending and failed queries
 * render nothing. Studies below the k-anonymity floor show only the "just
 * started" invitation. At or above the floor the line reports how many others
 * took part (consented participants) or the total participant count, followed
 * by the cached-count info tooltip. Below the floor the invite or joined line
 * is followed by an info button explaining the floor.
 *
 * @param props - Study and consent status.
 * @returns The goal line, or null while the count is pending or failed.
 */
export function CollectiveGoal({
  study,
  isConsented
}: Readonly<CollectiveGoalProps>) {
  const t = useTranslations('research');
  const { data, isError } = useStudyParticipantCount(study.id, {
    enabled: true
  });

  if (data === undefined || isError) return null;

  const others = isConsented ? data - 1 : data;
  const belowFloor =
    data < COMPLETION_COUNT_FLOOR ||
    (isConsented && others < COMPLETION_COUNT_FLOOR);
  const target = getResearchTarget(study);

  return (
    <div
      data-testid='collective-goal'
      className='text-muted-foreground flex flex-col gap-1 text-xs'
    >
      {belowFloor ? (
        <div className='flex items-center gap-1'>
          <span>
            {isConsented ? t('goal.early_joined') : t('goal.early_invite')}
          </span>
          <EarlyCountInfo />
        </div>
      ) : (
        <>
          <div className='flex items-center gap-1'>
            <span>
              {isConsented
                ? t('goal.joined_with_you', { others })
                : t('goal.joined', { count: data })}
            </span>
            <ParticipantCountInfo />
          </div>
          {target === null ? null : (
            <GoalProgress count={data} target={target} />
          )}
          {target !== null && target > data ? (
            <span>{t('goal.remaining', { remaining: target - data })}</span>
          ) : null}
        </>
      )}
    </div>
  );
}
