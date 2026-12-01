'use client';

import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';

/** Props of the participant progress block. */
export interface ParticipantProgressProps {
  /** Number of participants who joined the study. */
  count: number;
  /** Participant target; missing or 0 means no target was set. */
  target?: number | null;
  /** Shows a skeleton instead of the count while the count loads. */
  isLoading?: boolean;
  /** Optional muted label shown under the count, e.g. 'In batch 2'. */
  scopeLabel?: string;
}

const TEXT_CLASS = 'text-charcoal-700 text-sm';
const SCOPE_CLASS = 'text-muted-foreground text-xs';

/**
 * Shows how many participants joined a study against its target.
 *
 * With a target it renders the count line plus a capped progress bar; without
 * one it renders the count alone, so a missing target never reads as
 * "1 of 0 participants". A positive count always shows a visibly non-empty bar
 * even when the rounded percentage would be 0.
 *
 * @param props - Count, target, loading flag and optional scope label.
 * @returns The progress block, or a skeleton while loading.
 */
export default function ParticipantProgress({
  count,
  target,
  isLoading = false,
  scopeLabel
}: Readonly<ParticipantProgressProps>) {
  const t = useTranslations('research');

  if (isLoading) {
    return (
      <Skeleton
        data-testid='participant-progress-skeleton'
        className='h-4 w-32'
      />
    );
  }

  const safeTarget = target ?? 0;

  if (safeTarget <= 0) {
    const countKey =
      count === 1
        ? 'researcher_card.count_no_target_one'
        : 'researcher_card.count_no_target';

    return (
      <div className='flex flex-col gap-1'>
        <p data-testid='participant-progress-count' className={TEXT_CLASS}>
          {t(countKey, { count })}
        </p>
        {scopeLabel === undefined ? null : (
          <p data-testid='participant-progress-scope' className={SCOPE_CLASS}>
            {scopeLabel}
          </p>
        )}
      </div>
    );
  }

  const rounded = Math.round((count / safeTarget) * 100);
  const percent = Math.min(100, count > 0 ? Math.max(1, rounded) : rounded);

  return (
    <div data-testid='participant-progress' className='flex flex-col gap-2'>
      <div className='flex flex-col gap-1'>
        <p className={TEXT_CLASS}>
          {t('researcher_card.count', { count, target: safeTarget })}
        </p>
        {scopeLabel === undefined ? null : (
          <p data-testid='participant-progress-scope' className={SCOPE_CLASS}>
            {scopeLabel}
          </p>
        )}
      </div>
      <Progress
        aria-label={t('goal.bar_label')}
        value={percent / 100}
        className='h-2'
      />
    </div>
  );
}
