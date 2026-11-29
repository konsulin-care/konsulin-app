import { useTranslations } from '@/i18n';
import Link from 'next/link';

export interface TakePartPanelProps {
  studyId: string;
  isJoined: boolean;
  batchComplete?: boolean;
  isRepeated?: boolean;
  /** Formatted date the next batch opens, when none is open. */
  nextBatchOpens?: string;
  isClosed?: boolean;
  isLead?: boolean;
}

/**
 * Participant status panel for a study page.
 *
 * The take-part and continue actions live in the page FAB, so this panel only
 * renders the helper, status texts, and links for the viewer's state.
 *
 * @param props Viewer state and study id.
 * @returns The panel for the viewer's current state, or null when the FAB owns it.
 */
export function TakePartPanel({
  studyId,
  isJoined,
  batchComplete,
  isRepeated,
  nextBatchOpens,
  isClosed,
  isLead
}: Readonly<TakePartPanelProps>) {
  const t = useTranslations('research');
  const tc = useTranslations('common');

  if (isLead) {
    return (
      <div className='flex flex-col gap-2'>
        <p className='text-muted-foreground text-sm'>
          {t('take_part.researcher_note')}
        </p>
        <Link
          href={`/research/edit?id=${studyId}&page=title`}
          className='inline-flex min-h-11 items-center rounded-lg text-sm font-medium underline'
        >
          {t('take_part.manage_study')}
        </Link>
      </div>
    );
  }

  if (isClosed) {
    return (
      <div className='flex flex-col gap-2'>
        <p className='font-medium'>{t('overview.status_closed')}</p>
        {isJoined && (
          <Link
            href={`/report?id=${studyId}`}
            className='inline-flex min-h-11 items-center rounded-lg text-sm font-medium underline'
          >
            {t('take_part.see_report')}
          </Link>
        )}
      </div>
    );
  }

  if (!isJoined && nextBatchOpens) {
    return (
      <p className='text-muted-foreground text-sm'>
        {tc('report.next_batch_opens', { date: nextBatchOpens })}
      </p>
    );
  }

  if (!isJoined) {
    return (
      <p className='text-muted-foreground text-sm'>{t('take_part.helper')}</p>
    );
  }

  if (batchComplete) {
    return (
      <div className='flex flex-col gap-2'>
        <p className='font-medium'>{t('take_part.batch_done')}</p>
        <p className='text-muted-foreground text-sm'>
          {isRepeated
            ? t('take_part.after_repeated')
            : t('take_part.after_one_time')}
        </p>
        <Link
          href={`/report?id=${studyId}`}
          className='inline-flex min-h-11 items-center rounded-lg text-sm font-medium underline'
        >
          {t('take_part.see_report')}
        </Link>
      </div>
    );
  }

  return null;
}
