'use client';

import { Button } from '@/components/ui/button';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useShareStudy } from '@/hooks/useShareStudy';
import { useTranslations } from '@/i18n';
import { Share2 } from 'lucide-react';
import type { MouseEvent } from 'react';
import { toast } from 'react-toastify';

/** Props of the researcher study share button. */
export interface StudyShareButtonProps {
  /** Study id used to build the `/study?id=` deep link. */
  studyId: string;
  /** Research study title interpolated into the shared text. */
  title?: string;
  /** Recruitment organization id appended as `org=<id>` to the share link. */
  recruitmentOrganizationId?: string;
  /** `footer` renders the labelled full-width button, `icon` an icon-only one. */
  variant: 'footer' | 'icon';
}

/**
 * Share button for the researcher study card footer and the manage page.
 *
 * Uses the native share sheet on coarse-pointer (touch) devices and otherwise
 * copies the `/study?id=` link, showing the "Link copied." toast. Click events
 * never bubble to the surrounding card link. The component is meant to sit
 * above a stretched card overlay, hence the `relative z-10` classes.
 *
 * @param props - Study to share, title, recruitment organization, and the
 *   visual variant.
 * @returns The share button element.
 */
export default function StudyShareButton({
  studyId,
  title,
  recruitmentOrganizationId,
  variant
}: Readonly<StudyShareButtonProps>) {
  const t = useTranslations('research');
  const isCoarsePointer = useMediaQuery('(pointer: coarse)');
  const { handleShare } = useShareStudy({
    studyId,
    isPatient: false,
    organizationId: recruitmentOrganizationId,
    title,
    nativeShare: isCoarsePointer,
    onCopied: () => toast.success(t('manage.link_copied'))
  });

  /** Stop the card overlay from navigating and trigger the share handler. */
  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    void handleShare(); // skipcq: JS-0098 — fire-and-forget share
  };

  if (variant === 'icon') {
    return (
      <Button
        type='button'
        variant='ghost'
        size='icon'
        aria-label={t('manage.share_link')}
        className='relative z-10 min-h-11 min-w-11'
        onClick={handleClick}
      >
        <Share2 className='h-4 w-4' aria-hidden='true' />
      </Button>
    );
  }

  return (
    <button
      type='button'
      className='border-border text-charcoal-600 hover:bg-muted relative z-10 -mx-4 mt-auto -mb-4 flex h-12 w-[calc(100%+2rem)] items-center justify-center gap-2 rounded-b-lg border-t text-sm whitespace-nowrap'
      onClick={handleClick}
    >
      <Share2 className='h-4 w-4' aria-hidden='true' />
      {isCoarsePointer
        ? t('researcher_card.tap_to_share')
        : t('researcher_card.click_to_share')}
    </button>
  );
}
