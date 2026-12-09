'use client';

import StudyShareButton from '@/app/research/researcher/study-share-button';
import { StudyStatusChip } from '@/app/research/researcher/study-status-chip';
import { useTranslations } from '@/i18n';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import Link from 'next/link';

/** Props of the manage page header. */
export interface ManageHeaderProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Status derived by `researcherStudyStatus`. */
  status: ResearcherStudyStatus;
  /** Present when one of the researcher's orgs collaborates on the study. */
  recruitmentOrganizationId?: string;
}

/**
 * Header of the manage page: back link to the researcher home, sponsor, study
 * title, status chip and the share action.
 *
 * The action row wraps under the title block on phones and sits to the right on
 * wider screens. Page level actions (update, export) live in the content action
 * bar instead.
 *
 * @param props - Study, its derived status and the recruitment organization.
 * @returns The header element.
 */
export default function ManageHeader({
  study,
  status,
  recruitmentOrganizationId
}: Readonly<ManageHeaderProps>) {
  const t = useTranslations('research');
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
          recruitmentOrganizationId={recruitmentOrganizationId}
        />
      </div>
    </header>
  );
}

/** Props of the manage header action row. */
interface ManageActionsProps {
  /** Identifier of the study used by the share action. */
  studyId: string;
  /** Recruitment organization id forwarded to the share action. */
  recruitmentOrganizationId?: string;
}

/**
 * Action row of the manage header: the study share icon only.
 *
 * @param props - Study id and optional recruitment organization id.
 * @returns The action row element.
 */
function ManageActions({
  studyId,
  recruitmentOrganizationId
}: Readonly<ManageActionsProps>) {
  return (
    <div className='flex flex-wrap items-center gap-2'>
      <StudyShareButton
        studyId={studyId}
        recruitmentOrganizationId={recruitmentOrganizationId}
        variant='icon'
      />
    </div>
  );
}
