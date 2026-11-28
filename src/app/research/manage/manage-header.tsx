'use client';

import StudyShareButton from '@/app/research/researcher/study-share-button';
import { StudyStatusChip } from '@/app/research/researcher/study-status-chip';
import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import { Pencil } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

/** Props of the manage page header. */
export interface ManageHeaderProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Status derived by `researcherStudyStatus`. */
  status: ResearcherStudyStatus;
}

/**
 * Header of the manage page: back link to the researcher home, sponsor, study
 * title, status chip and the share, edit and export actions.
 *
 * The action row wraps under the title block on phones and sits to the right on
 * wider screens.
 *
 * @param props - Study and its derived status.
 * @returns The header element.
 */
export default function ManageHeader({
  study,
  status
}: Readonly<ManageHeaderProps>) {
  const t = useTranslations('research');
  const [showComingSoon, setShowComingSoon] = useState(false);
  const studyId = study.study.id ?? '';

  return (
    <header className='flex flex-col gap-4'>
      <Link
        href='/'
        className='text-turquoise-deep w-fit text-sm font-medium underline-offset-4 hover:underline'
      >
        {t('manage.back')}
      </Link>
      <div className='flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'>
        <div className='flex min-w-0 flex-col gap-2'>
          <p className='text-muted-foreground text-xs'>
            {study.study.sponsor?.display ?? t('side_facts.run_by_fallback')}
          </p>
          <h1 className='text-foreground text-2xl font-bold'>
            {study.study.title ?? ''}
          </h1>
          <StudyStatusChip status={status} />
        </div>
        <ManageActions
          studyId={studyId}
          exportLabel={t('manage.export_action')}
          onExport={() => {
            setShowComingSoon(true);
          }}
        />
      </div>
      {showComingSoon ? (
        <p role='status' className='text-muted-foreground text-sm'>
          {t('manage.export_coming_soon')}
        </p>
      ) : null}
    </header>
  );
}

/** Props of the manage header action row. */
interface ManageActionsProps {
  /** Identifier of the study used by the share and edit actions. */
  studyId: string;
  /** Translated label of the export button. */
  exportLabel: string;
  /** Called when the export button is pressed. */
  onExport: () => void;
}

/**
 * Action row of the manage header: share, edit and export.
 *
 * @param props - Study id, export label and export handler.
 * @returns The action row element.
 */
function ManageActions({
  studyId,
  exportLabel,
  onExport
}: Readonly<ManageActionsProps>) {
  const t = useTranslations('research');

  return (
    <div className='flex flex-wrap items-center gap-2'>
      <StudyShareButton studyId={studyId} variant='icon' />
      <Button asChild variant='ghost' size='icon' className='min-h-11 min-w-11'>
        <Link
          href={`/research/edit?id=${studyId}&page=title`}
          aria-label={t('manage.edit_action')}
        >
          <Pencil className='h-4 w-4' aria-hidden='true' />
        </Link>
      </Button>
      <Button
        type='button'
        variant='default'
        className='min-h-11'
        onClick={onExport}
      >
        {exportLabel}
      </Button>
    </div>
  );
}
