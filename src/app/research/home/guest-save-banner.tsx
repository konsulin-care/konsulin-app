'use client';

import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import { readAnonymousSessionExpiry } from '@/services/anonymous-session';
import { guestClaimDeadline } from '@/utils/guest-claim-deadline';
import Link from 'next/link';

/** Props of the guest save banner on the participant home. */
export interface GuestSaveBannerProps {
  /** ISO timestamp of the guest's most recent authored response. */
  authored?: string | null;
  /** Id of the study that response belongs to. */
  studyId?: string | null;
  /** True when the viewer is a signed-in patient, who needs no saving. */
  isPatient?: boolean;
  /** Overrides the current time, for deterministic rendering. */
  now?: Date;
}

/**
 * Quiet guest banner: the report behind a recent guest response can still be
 * saved, with a button link to that study's report.
 *
 * @param props - Authored timestamp, study id, role flag and clock override.
 * @returns The banner element, or null when it does not apply.
 */
export default function GuestSaveBanner({
  authored = null,
  studyId = null,
  isPatient = false,
  now = new Date()
}: Readonly<GuestSaveBannerProps>) {
  const t = useTranslations('research');

  if (isPatient || !studyId) return null;

  const deadline = guestClaimDeadline({
    expiresAt: readAnonymousSessionExpiry(),
    authored: authored ? [authored] : []
  });

  if (deadline === null || now.getTime() >= deadline) return null;

  return (
    <aside
      data-testid='guest-save-banner'
      className='border-border bg-card flex flex-col gap-3 rounded-lg border p-4'
    >
      <p className='text-charcoal-700 text-sm leading-relaxed'>
        {t('guest_save.body')}
      </p>
      <Button variant='secondary' asChild className='min-h-11 w-fit rounded-lg'>
        <Link href={`/report?id=${studyId}`}>{t('guest_save.cta')}</Link>
      </Button>
    </aside>
  );
}
