'use client';

import StudyShareButton from '@/app/research/researcher/study-share-button';
import { StudyStatusChip } from '@/app/research/researcher/study-status-chip';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearcherStudyStatus } from '@/utils/fhir/researcher-study-status';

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
 * Body summary row of the manage page: status chip and share action.
 *
 * The page title and sponsor live in the AppBar. Page level actions (update,
 * export) live in the content action bar instead.
 *
 * @param props - Study, its derived status and the recruitment organization.
 * @returns The summary row element.
 */
export default function ManageHeader({
  study,
  status,
  recruitmentOrganizationId
}: Readonly<ManageHeaderProps>) {
  const studyId = study.study.id ?? '';

  return (
    <div className='flex flex-wrap items-center justify-between gap-2'>
      <StudyStatusChip status={status} />
      <ManageActions
        studyId={studyId}
        recruitmentOrganizationId={recruitmentOrganizationId}
      />
    </div>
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
