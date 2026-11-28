'use client';

import { BatchSegments } from '@/app/research/researcher/batch-segments';
import ParticipantProgress from '@/app/research/researcher/participant-progress';
import StudyShareButton from '@/app/research/researcher/study-share-button';
import { StudyStatusChip } from '@/app/research/researcher/study-status-chip';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import {
  useBatchParticipantCount,
  useStudyParticipantCount
} from '@/services/api/research-counts';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { getResearchTarget } from '@/utils/fhir/research-target';
import type { StudyBatchLine } from '@/utils/fhir/researcher-card-summary';
import { summarizeStudyCard } from '@/utils/fhir/researcher-card-summary';
import { researcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import { formatBatchDate } from '@/utils/format-batch-date';
import { localDateOf } from '@/utils/local-date';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';

/** Props of the researcher study card. */
export interface ResearcherStudyCardProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Reference date, yyyy-mm-dd. Defaults to the local date today. */
  today?: string;
}

const CARD_CLASS =
  'border-border bg-card relative flex h-full flex-col gap-3 rounded-lg border p-4 transition-shadow hover:ring-2 hover:ring-turquoise-deep focus-within:ring-2 focus-within:ring-turquoise-deep';
const TITLE_ROW_CLASS =
  'text-foreground flex min-h-11 items-start gap-1 text-base font-bold';
const META_CLASS = 'text-muted-foreground text-xs';
const BODY_CLASS = 'text-charcoal-700 text-sm';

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
  const locale = useLocale();
  const studyId = study.study.id ?? '';
  const title = study.study.title ?? '';
  const target = getResearchTarget(study.study) ?? 0;
  const reference = today ?? localDateOf(new Date().toISOString());
  const status = researcherStudyStatus(study.study, study.batches, reference);
  const summary = summarizeStudyCard(study.study, study.batches, reference);
  const focusBatch = summary.focusBatch;

  // Both hooks run on every render so the hook order stays stable; the batch
  // hook receives null and stays idle when no batch is open.
  const { data: batchCount, isLoading: isBatchLoading } =
    useBatchParticipantCount(focusBatch?.batch ?? null);
  const { data: studyCount, isLoading: isStudyLoading } =
    useStudyParticipantCount(study.study.id);

  const count = focusBatch === null ? (studyCount ?? 0) : (batchCount ?? 0);
  const isCountLoading = focusBatch === null ? isStudyLoading : isBatchLoading;
  const scopeLabel =
    focusBatch === null
      ? undefined
      : t('researcher_card.batch_scope', { index: focusBatch.index });

  return (
    <section
      data-testid='researcher-study-card'
      id={`study-${studyId}`}
      className={CARD_CLASS}
    >
      <div className='flex flex-col gap-1'>
        <p className={META_CLASS}>
          {study.study.sponsor?.display ?? t('side_facts.run_by_fallback')}
        </p>
        <h3 className={TITLE_ROW_CLASS}>
          <Link
            href={`/research/manage?id=${studyId}`}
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
      <StudyStatusChip status={status} />
      <BatchSegments
        batches={study.batches}
        today={reference}
        findingBatchIds={summary.findingBatchIds}
      />
      <p className={META_CLASS}>
        {batchLineText(summary.batchLine, locale, t)}
      </p>
      <div data-testid='participant-row'>
        <ParticipantProgress
          count={count}
          target={target}
          isLoading={isCountLoading}
          scopeLabel={scopeLabel}
        />
      </div>
      <p data-testid='findings-row' className={BODY_CLASS}>
        {t('researcher_card.findings', {
          posted: summary.findingsPosted,
          total: summary.findingsTotal
        })}
      </p>
      <div className='mt-auto'>
        <StudyShareButton studyId={studyId} title={title} variant='footer' />
      </div>
    </section>
  );
}
