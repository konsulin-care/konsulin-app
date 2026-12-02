'use client';

import { Button } from '@/components/ui/button';
import { useClaimReport } from '@/hooks/useClaimReport';
import { useCountdown } from '@/hooks/useCountdown';
import { useTranslations } from '@/i18n';
import type { ResearchBatch } from '@/utils/fhir/research';

/** Props for the guest save card. */
export interface ReportSaveCardProps {
  /** Study id used to build the post-claim report path. */
  studyId: string;
  /** The next batch, or null when the completed batch is the last one. */
  nextBatch: ResearchBatch | null;
  /** Guest claim deadline in epoch milliseconds, or null when unknown. */
  deadline?: number | null;
}

/**
 * Guest-only card that explains why saving the report matters and shows the
 * remaining claim window.
 *
 * The findings benefit is always listed; the batch benefits only appear when
 * another batch follows. While the deadline has not passed the Save report
 * button runs the shared claim action. Once it passes, the card shows an
 * expired message and hides the button.
 *
 * @param props - Study id, the next batch (if any) and the claim deadline.
 */
export function ReportSaveCard({
  studyId,
  nextBatch,
  deadline = null
}: Readonly<ReportSaveCardProps>) {
  const t = useTranslations('common');
  const handleClaim = useClaimReport({ path: `/report?id=${studyId}` });
  const countdown = useCountdown(deadline);
  const hasNextBatch = nextBatch !== null;
  const expired = deadline !== null && countdown.expired;

  const benefits = hasNextBatch
    ? [
        t('report.save_benefit_findings'),
        t('report.save_benefit_compare'),
        t('report.save_benefit_reminder')
      ]
    : [t('report.save_benefit_findings')];

  return (
    <section
      data-testid='report-save-card'
      className='border-border bg-card rounded-lg border p-4'
    >
      <p
        data-testid='report-save-headline'
        className='text-foreground text-sm font-semibold'
      >
        {t('report.save_headline')}
      </p>

      <ul className='text-muted-foreground mt-2 space-y-1 text-xs leading-relaxed'>
        {benefits.map(benefit => (
          <li key={benefit}>{benefit}</li>
        ))}
      </ul>

      {expired ? (
        <p
          data-testid='report-save-expired'
          className='text-muted-foreground mt-3 text-xs leading-relaxed'
        >
          {t('report.save_expired')}
        </p>
      ) : (
        <div className='mt-3 flex flex-wrap items-center gap-3'>
          {deadline !== null && (
            <p className='text-muted-foreground text-xs whitespace-nowrap'>
              {t('report.save_within')}{' '}
              <span
                role='timer'
                aria-live='off'
                data-testid='report-save-countdown'
                className='text-foreground font-mono tabular-nums'
              >
                {countdown.label}
              </span>
            </p>
          )}

          <Button
            type='button'
            data-testid='report-save-button'
            className='min-h-11 w-full flex-1'
            onClick={handleClaim}
          >
            {t('report.fab_claim')}
          </Button>
        </div>
      )}
    </section>
  );
}
