'use client';

import { BatchSegments } from '@/app/research/researcher/batch-segments';
import StudyShareButton from '@/app/research/researcher/study-share-button';
import { studyKind } from '@/app/study/study-facts';
import type { OverviewStatus } from '@/app/study/study-overview';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import type { StudyProgress } from '@/utils/fhir/research';
import { getNextBatch } from '@/utils/fhir/research-schedule';
import { readFindings } from '@/utils/fhir/study-findings';
import { readStudyProfile } from '@/utils/fhir/study-profile';
import { formatBatchDate } from '@/utils/format-batch-date';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

/** Props of the joined study card on the participant home. */
export interface JoinedStudyCardProps {
  /** Progress of a study the participant has joined. */
  progress: StudyProgress;
  /** Reference date, yyyy-mm-dd. */
  today: string;
  /** Overrides the status derived from the study and its progress. */
  status?: OverviewStatus;
  /** Configured Konsulin organization id, when known. */
  konsulinOrganizationId?: string;
  /** True while the underlying research data is loading. */
  isLoading?: boolean;
  /** True when the underlying research data failed to load. */
  isError?: boolean;
}

const CARD_CLASS =
  'border-border bg-card relative flex h-full flex-col gap-3 rounded-lg border p-4 transition-shadow hover:ring-2 hover:ring-turquoise-deep focus-within:ring-2 focus-within:ring-turquoise-deep';
const TITLE_ROW_CLASS =
  'text-foreground flex min-h-11 items-start gap-1 text-base font-bold';
const META_CLASS = 'text-muted-foreground text-xs';
const BODY_CLASS = 'text-charcoal-700 text-sm';
const CHIP_CLASS =
  'inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-medium';

/** Signature of the research translator. */
type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string;

/**
 * Derives the chip status of a joined study.
 *
 * @param progress - Study progress.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The overview status for the chip.
 */
function statusOf(progress: StudyProgress, today: string): OverviewStatus {
  if (progress.study.status !== 'active') return 'closed';
  if (progress.currentBatch) {
    return progress.isComplete ? 'shared' : 'needs_you';
  }
  return getNextBatch(progress.batches, today) ? 'open' : 'closed';
}

/**
 * Builds the group and lead line of the card.
 *
 * @param progress - Study progress.
 * @param konsulinOrganizationId - Configured Konsulin organization id.
 * @param fallbackGroup - Group name when the study has no sponsor.
 * @param translate - Translator for the research namespace.
 * @returns The group and lead line.
 */
function groupLeadLine(
  progress: StudyProgress,
  konsulinOrganizationId: string,
  fallbackGroup: string,
  translate: Translate
): string {
  const profile = readStudyProfile(progress.study, konsulinOrganizationId);
  const group = profile.groupName ?? fallbackGroup;
  if (!profile.leadName) return group;
  return translate('overview.kicker', { group, name: profile.leadName });
}

/**
 * Status chip of the joined study card.
 *
 * @param props - Status to label.
 * @returns The chip element.
 */
function StatusChip({ status }: Readonly<{ status: OverviewStatus }>) {
  const t = useTranslations('research');
  const accent = status === 'needs_you' || status === 'open';
  return (
    <span
      data-testid='joined-card-status'
      data-status={status}
      className={`${CHIP_CLASS} ${
        accent ? 'bg-accent text-foreground' : 'bg-muted text-charcoal-700'
      }`}
    >
      {t(`overview.status_${status}`)}
    </span>
  );
}

/**
 * Kind line of the card, e.g. "Batch 2 of 3" or "One-time study".
 *
 * @param progress - Study progress.
 * @param translate - Translator for the research namespace.
 * @returns The kind line text.
 */
function kindLine(progress: StudyProgress, translate: Translate): string {
  const kind = studyKind(progress);
  return kind.kind === 'one-time'
    ? translate('overview.kind_one_time')
    : translate('overview.kind_batch', {
        index: kind.index,
        total: kind.total
      });
}

/**
 * Meta line: the kind line plus the closing date of the current batch, the
 * opening date of the next one, or nothing when no batch is scheduled.
 *
 * @param progress - Study progress.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The meta line text.
 */
function MetaLine({
  progress,
  today
}: Readonly<{ progress: StudyProgress; today: string }>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const kind = kindLine(progress, t);

  if (progress.currentBatch) {
    return (
      <p data-testid='joined-card-meta' className={META_CLASS}>
        {t('joined_card.meta_closes', {
          kind,
          date: formatBatchDate(progress.currentBatch.end, locale)
        })}
      </p>
    );
  }

  const next = getNextBatch(progress.batches, today);
  if (!next) {
    return (
      <p data-testid='joined-card-meta' className={META_CLASS}>
        {kind}
      </p>
    );
  }

  return (
    <p data-testid='joined-card-meta' className={META_CLASS}>
      {t('joined_card.meta_opens', {
        kind: t('overview.kind_batch', {
          index: progress.batches.indexOf(next) + 1,
          total: progress.batches.length
        }),
        date: formatBatchDate(next.start, locale)
      })}
    </p>
  );
}

/**
 * Progress row: questionnaires still to answer in the current batch, or the
 * shared confirmation once the batch is complete.
 *
 * @param props - Study progress.
 * @returns The progress row, or null when no batch is open.
 */
function ProgressRow({ progress }: Readonly<{ progress: StudyProgress }>) {
  const t = useTranslations('research');
  if (!progress.currentBatch) return null;
  return (
    <p data-testid='joined-card-progress' className={BODY_CLASS}>
      {progress.isComplete
        ? t('joined_card.shared_batch')
        : t('joined_card.questionnaires_done', {
            completed: progress.completedCount,
            total: progress.totalCount
          })}
    </p>
  );
}

/**
 * Findings row, rendered only when the study has posted findings.
 *
 * @param props - Study to read the findings from.
 * @returns The findings row, or null when there is nothing to read.
 */
function FindingsRow({ progress }: Readonly<{ progress: StudyProgress }>) {
  const t = useTranslations('research');
  const count = readFindings(progress.study).length;
  if (count === 0) return null;
  return (
    <p data-testid='joined-card-findings' className={BODY_CLASS}>
      {t('joined_card.findings_to_read', { count })}
    </p>
  );
}

/**
 * Loading placeholder of the joined study card.
 *
 * @returns Skeleton blocks.
 */
function CardLoading() {
  const t = useTranslations('research');
  return (
    <output
      data-testid='joined-card-loading'
      aria-busy='true'
      aria-label={t('loading_label')}
      className='flex flex-col gap-2'
    >
      <Skeleton className='h-6 w-2/3 rounded-lg' />
      <Skeleton className='h-16 w-full rounded-lg' />
    </output>
  );
}

/**
 * Participant home card for one joined study: kicker, whole-card title link,
 * status chip, batch segments, meta and progress rows, findings row and the
 * unattributed share footer.
 *
 * @param props - Study progress, reference date, status override and states.
 * @returns The card element.
 */
export default function JoinedStudyCard({
  progress,
  today,
  status,
  konsulinOrganizationId = '',
  isLoading = false,
  isError = false
}: Readonly<JoinedStudyCardProps>) {
  const t = useTranslations('research');
  const tCommon = useTranslations('common');

  if (isLoading) return <CardLoading />;
  if (isError) {
    return (
      <p role='alert' data-testid='joined-card-error' className='text-sm'>
        {tCommon('error.title')}
      </p>
    );
  }

  const studyId = progress.study.id ?? '';
  const title = progress.study.title ?? '';
  const chipStatus = status ?? statusOf(progress, today);
  const groupLead = groupLeadLine(
    progress,
    konsulinOrganizationId,
    t('side_facts.run_by_fallback'),
    t
  );

  return (
    <section data-testid='joined-study-card' className={CARD_CLASS}>
      <div className='flex flex-col gap-1'>
        <p className={META_CLASS}>{groupLead}</p>
        <h3 className={TITLE_ROW_CLASS}>
          <Link
            href={`/study?id=${studyId}`}
            className='flex items-start gap-1 after:absolute after:inset-0'
          >
            <span className='line-clamp-2'>{title}</span>
            <ChevronRight
              className='mt-0.5 h-4 w-4 shrink-0'
              aria-hidden='true'
            />
          </Link>
        </h3>
      </div>
      <StatusChip status={chipStatus} />
      <BatchSegments batches={progress.batches} today={today} />
      <MetaLine progress={progress} today={today} />
      <ProgressRow progress={progress} />
      <FindingsRow progress={progress} />
      <StudyShareButton studyId={studyId} title={title} variant='footer' />
    </section>
  );
}
