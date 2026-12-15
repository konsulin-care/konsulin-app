'use client';

import { CardTitleLink } from '@/app/research/card-title-link';
import { BatchSegments } from '@/app/research/researcher/batch-segments';
import ParticipantProgress from '@/app/research/researcher/participant-progress';
import StudyShareButton from '@/app/research/researcher/study-share-button';
import { StudyStatusChip } from '@/app/research/researcher/study-status-chip';
import { Skeleton } from '@/components/ui/skeleton';
import { useInView } from '@/hooks/useInView';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import { useStudyCardCounts } from '@/services/api/research-counts';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { getResearchTarget } from '@/utils/fhir/research-target';
import type { StudyBatchLine } from '@/utils/fhir/researcher-card-summary';
import { summarizeStudyCard } from '@/utils/fhir/researcher-card-summary';
import { researcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import { formatBatchDate } from '@/utils/format-batch-date';
import { localDateOf } from '@/utils/local-date';

/** Props of the researcher study card. */
export interface ResearcherStudyCardProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Reference date, yyyy-mm-dd. Defaults to the local date today. */
  today?: string;
}

const CARD_CLASS =
  'border-border bg-card relative flex h-full flex-col gap-3 rounded-lg border p-4 transition-shadow hover:ring-2 hover:ring-turquoise-deep focus-within:ring-2 focus-within:ring-turquoise-deep';
const META_CLASS = 'text-muted-foreground text-xs';
const BODY_CLASS = 'text-charcoal-700 text-sm';

/** One study batch as stored on the researcher fixture. */
type StudyBatch = ResearchStudyWithBatches['batches'][number];

/**
 * Picks the batch whose response counts the card reports on.
 *
 * Prefers the open batch (earliest closing when several), otherwise the most
 * recently started batch. Returns null when no batch has started.
 *
 * @param batches - The study batches in display order.
 * @param openBatch - The open batch resolved by `summarizeStudyCard`, if any.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The focus batch, or null.
 */
function focusBatchOf(
  batches: StudyBatch[],
  openBatch: StudyBatch | undefined,
  today: string
): StudyBatch | null {
  const latestStarted = batches
    .filter(b => b.start <= today)
    .toSorted((a, b) => b.start.localeCompare(a.start))[0];
  return openBatch ?? latestStarted ?? null;
}

/**
 * Translates the summarized batch line into its card label.
 *
 * @param line - Batch line produced by `summarizeStudyCard`.
 * @param locale - Active UI locale used for dates.
 * @param t - Research translator.
 * @returns The localized batch line text.
 */
function batchLineText(
  line: StudyBatchLine,
  locale: ReturnType<typeof useLocale>,
  t: ReturnType<typeof useTranslations>
): string {
  switch (line.kind) {
    case 'open': {
      return t('researcher_card.batch_open', {
        index: line.index,
        total: line.total,
        date: formatBatchDate(line.date, locale)
      });
    }
    case 'upcoming': {
      return t('researcher_card.batch_upcoming', {
        index: line.index,
        total: line.total,
        date: formatBatchDate(line.date, locale)
      });
    }
    case 'closed': {
      return t('researcher_card.batch_all_closed', { total: line.total });
    }
    default: {
      return t('researcher_card.no_batches');
    }
  }
}

/**
 * Researcher study card: sponsor, stretched title link, status chip, batch
 * segments and line, participant progress, findings progress and a footer
 * share button. Every row renders on every card so heights stay uniform.
 *
 * @param props - Study and optional reference date.
 * @returns The researcher study card element.
 */
export default function ResearcherStudyCard({
  study,
  today
}: Readonly<ResearcherStudyCardProps>) {
  const t = useTranslations('research');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const studyId = study.study.id ?? '';
  const title = study.study.title ?? '';
  const target = getResearchTarget(study.study) ?? 0;
  const reference = today ?? localDateOf(new Date().toISOString());
  const status = researcherStudyStatus(study.study, study.batches, reference);
  const summary = summarizeStudyCard(study.study, study.batches, reference);
  const focusBatch = focusBatchOf(
    study.batches,
    summary.focusBatch?.batch,
    reference
  );
  const startedBatches = study.batches.filter(b => b.start <= reference);
  const focusStarted = startedBatches.some(b => b.id === focusBatch?.id);

  const { ref: cardRef, isInView } = useInView<HTMLElement>();
  const { responses, completions, participants, isPending, isError } =
    useStudyCardCounts(studyId, focusBatch?.id, {
      includeCompletions: focusStarted,
      enabled: isInView
    });

  return (
    <section
      ref={cardRef}
      data-testid='researcher-study-card'
      id={`study-${studyId}`}
      className={CARD_CLASS}
    >
      <div className='flex flex-col gap-1'>
        <p className={META_CLASS}>
          {study.study.sponsor?.display ?? t('side_facts.run_by_fallback')}
        </p>
        <CardTitleLink href={`/research/manage?id=${studyId}`} title={title} />
      </div>
      <StudyStatusChip status={status} />
      <BatchSegments
        batches={study.batches}
        today={reference}
        findingBatchIds={summary.findingBatchIds}
      />
      <p className={META_CLASS}>
        {batchLineText(summary.batchLine, locale, t)}
      </p>
      {isError ? (
        <div
          role='alert'
          data-testid='card-counts-error'
          className='text-destructive text-sm'
        >
          {tCommon('error.title')}
        </div>
      ) : (
        <>
          <div data-testid='participant-row'>
            <ParticipantProgress
              count={participants}
              target={target}
              isLoading={isPending}
            />
          </div>
          <div data-testid='responses-row' className={BODY_CLASS}>
            {isPending ? (
              <Skeleton data-testid='responses-skeleton' className='h-4 w-24' />
            ) : (
              t('researcher_card.responses', { count: responses })
            )}
          </div>
          {focusStarted ? (
            <div data-testid='completions-row' className={BODY_CLASS}>
              {isPending ? (
                <Skeleton
                  data-testid='completions-skeleton'
                  className='h-4 w-24'
                />
              ) : (
                t('researcher_card.completions', { count: completions })
              )}
            </div>
          ) : null}
        </>
      )}
      <p data-testid='findings-row' className={BODY_CLASS}>
        {t('researcher_card.findings', {
          posted: summary.findingsPosted,
          total: summary.findingsTotal
        })}
      </p>
      <StudyShareButton studyId={studyId} title={title} variant='footer' />
    </section>
  );
}
