'use client';

import AppDrawer from '@/components/ui/app-drawer';
import { Button } from '@/components/ui/button';
import { useClaimReport } from '@/hooks/useClaimReport';
import { useCountdown } from '@/hooks/useCountdown';
import { useGuestExitGuard } from '@/hooks/useGuestExitGuard';
import { useTranslations } from '@/i18n';
import type { ResearchBatch } from '@/utils/fhir/research';

import { guestSaveBenefits } from './save-benefits';

/** Props for the guest exit guard. */
export interface GuestExitGuardProps {
  /** Study id used to build the post-claim report path. */
  studyId: string;
  /** The next batch, or null when the completed batch is the last one. */
  nextBatch: ResearchBatch | null;
  /** Guest claim deadline in epoch milliseconds, or null when unknown. */
  deadline?: number | null;
  /** Whether the guard is active (guest with loaded responses). */
  enabled: boolean;
}

/**
 * Confirm surface shown when a guest is about to leave an unsaved report.
 *
 * Renders the shared AppDrawer (dialog at >=768px, bottom sheet below) with
 * the guard copy, the save benefits and the remaining save window. The
 * primary action runs the shared claim flow; the secondary action proceeds
 * with the navigation the visitor started.
 *
 * @param props - Study id, next batch, claim deadline and active flag.
 * @returns The guard surface, or an inert drawer when disabled.
 */
export function GuestExitGuard({
  studyId,
  nextBatch,
  deadline = null,
  enabled
}: Readonly<GuestExitGuardProps>) {
  const t = useTranslations('common');
  const { open, handleStay, handleLeave, disarm } = useGuestExitGuard({
    enabled,
    deadline
  });
  const countdown = useCountdown(deadline);
  const handleClaim = useClaimReport({ path: `/report?id=${studyId}` });
  const benefits = guestSaveBenefits(t, nextBatch);

  /** Disarms the guard so the claim navigation is never intercepted. */
  const handleSave = (): void => {
    disarm();
    handleClaim();
  };

  const leaveButton = (
    <Button
      type='button'
      variant='outline'
      size='lg'
      className='mt-2 w-full'
      data-testid='guest-exit-leave'
      onClick={handleLeave}
    >
      {t('report.guard_leave')}
    </Button>
  );

  return (
    <AppDrawer
      open={open}
      onClose={handleStay}
      title={t('report.guard_title')}
      description={t('report.guard_body')}
      ctaLabel={t('report.guard_save')}
      onCtaClick={handleSave}
      footerContent={leaveButton}
    >
      <ul
        data-testid='guest-exit-benefits'
        className='text-muted-foreground space-y-1 text-sm leading-relaxed'
      >
        {benefits.map(benefit => (
          <li key={benefit}>{benefit}</li>
        ))}
      </ul>

      <p className='text-muted-foreground mt-3 text-xs whitespace-nowrap'>
        {t('report.save_within')}{' '}
        <span
          role='timer'
          aria-live='off'
          data-testid='guest-exit-countdown'
          className='text-foreground font-mono tabular-nums'
        >
          {countdown.label}
        </span>
      </p>
    </AppDrawer>
  );
}
