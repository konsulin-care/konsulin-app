'use client';

import ParticipantProgress from '@/app/research/researcher/participant-progress';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import { cn } from '@/lib/utils';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import { getResearchTarget } from '@/utils/fhir/research-target';
import {
  owesFinding,
  researcherStudyStatus,
  type ResearcherStudyStatus
} from '@/utils/fhir/researcher-study-status';
import { readFindings } from '@/utils/fhir/study-findings';
import { formatBatchDate } from '@/utils/format-batch-date';
import { useMemo } from 'react';

/** Props of the manage-page timeline summary strip. */
export interface TimelineSummaryProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Reference date, yyyy-mm-dd. */
  today: string;
  /** Study-level participant count, or null when unavailable or failed. */
  participantCount: number | null;
  /** Study-level completed response count, or null when unavailable. */
  responseCount: number | null;
  /** Status derived by `researcherStudyStatus`; derived here when omitted. */
  status?: ResearcherStudyStatus;
}

/** A batch named by the summary sentence and whether it is closing. */
interface NamedBatch {
  /** Batch the sentence refers to. */
  batch: ResearchBatch;
  /** True when the batch is already open and will close on its end date. */
  closes: boolean;
}

const TILE_CLASS =
  'border-border bg-card flex min-w-0 flex-col gap-1 rounded-lg border p-3';
const DUE_TILE_CLASS = 'border-destructive bg-destructive/5';
const LABEL_CLASS = 'text-muted-foreground text-xs font-medium';
const VALUE_CLASS = 'text-foreground text-xl font-bold tabular-nums';

/**
 * Picks the batch the summary sentence names: the open batch first, then the
 * next upcoming one.
 *
 * @param batches - Study batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The open or next batch, or undefined when the study has none.
 */
function currentBatch(
  batches: readonly ResearchBatch[],
  today: string
): ResearchBatch | undefined {
  const open = batches.find(b => b.start <= today && today <= b.end);
  if (open) return open;
  return batches
    .filter(b => b.start > today)
    .toSorted((a, b) => a.start.localeCompare(b.start))[0];
}

/**
 * Derives the batch named by the summary sentence from the study status.
 *
 * @param batches - Study batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @param status - Status derived by `researcherStudyStatus`.
 * @returns The batch and whether it is closing, or undefined when unnamed.
 */
function namedBatch(
  batches: readonly ResearchBatch[],
  today: string,
  status: ResearcherStudyStatus
): NamedBatch | undefined {
  switch (status.kind) {
    case 'open': {
      const batch = batches.find(b => b.end === status.closesOn);
      return batch ? { batch, closes: true } : undefined;
    }
    case 'upcoming': {
      const batch = batches.find(b => b.start === status.opensOn);
      return batch ? { batch, closes: false } : undefined;
    }
    case 'finding-due': {
      const batch = currentBatch(batches, today);
      return batch ? { batch, closes: batch.start <= today } : undefined;
    }
    default: {
      return undefined;
    }
  }
}

/**
 * Stat grid of the manage timeline: four tiles (participants, batches closed,
 * findings posted, total responses) plus one plain sentence naming the open or
 * next batch. The findings tile is accented while a closed batch owes a
 * finding.
 *
 * @param props - Study, reference date and an optional pre-derived status.
 * @returns The summary strip element.
 */
export default function TimelineSummary({
  study,
  today,
  participantCount,
  responseCount,
  status
}: Readonly<TimelineSummaryProps>) {
  const t = useTranslations('research');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const derived = useMemo(
    () => status ?? researcherStudyStatus(study.study, study.batches, today),
    [status, study, today]
  );
  const target = getResearchTarget(study.study) ?? 0;
  const findings = useMemo(() => readFindings(study.study), [study.study]);
  const total = study.batches.length;
  const closed = study.batches.filter(b => b.end < today).length;
  const posted = study.batches.filter(b =>
    findings.some(f => f.batchId === b.id)
  ).length;
  const due = study.batches.some(b => owesFinding(b, findings, today));

  const named = useMemo(
    () => namedBatch(study.batches, today, derived),
    [derived, study.batches, today]
  );
  const batchesValue = `${closed} / ${total}`;
  const findingsValue = `${posted} / ${total}`;

  let sentence = t('researcher_card.batch_all_closed', { total });
  if (named) {
    const index = study.batches.indexOf(named.batch) + 1;
    sentence = named.closes
      ? t('researcher_card.batch_open', {
          index,
          total,
          date: formatBatchDate(named.batch.end, locale)
        })
      : t('researcher_card.batch_upcoming', {
          index,
          total,
          date: formatBatchDate(named.batch.start, locale)
        });
  }

  return (
    <section data-testid='timeline-summary' className='flex flex-col gap-3'>
      <div className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
        <div data-testid='timeline-tile-participants' className={TILE_CLASS}>
          <span className={LABEL_CLASS}>
            {t('manage.summary_participants')}
          </span>
          {participantCount === null ? (
            <span role='alert' data-testid='timeline-participants-error'>
              {tCommon('error.title')}
            </span>
          ) : (
            <ParticipantProgress count={participantCount} target={target} />
          )}
        </div>
        <div data-testid='timeline-tile-batches' className={TILE_CLASS}>
          <span className={LABEL_CLASS}>{t('manage.summary_batches')}</span>
          <span
            data-testid='timeline-tile-batches-value'
            className={VALUE_CLASS}
          >
            {batchesValue}
          </span>
        </div>
        <div
          data-testid='timeline-tile-findings'
          data-due={due ? 'true' : 'false'}
          className={cn(TILE_CLASS, due && DUE_TILE_CLASS)}
        >
          <span className={LABEL_CLASS}>{t('manage.summary_findings')}</span>
          <span
            data-testid='timeline-tile-findings-value'
            className={VALUE_CLASS}
          >
            {findingsValue}
          </span>
        </div>
        <div data-testid='timeline-tile-responses' className={TILE_CLASS}>
          <span className={LABEL_CLASS}>{t('manage.summary_responses')}</span>
          {responseCount === null ? (
            <span role='alert' data-testid='timeline-responses-error'>
              {tCommon('error.title')}
            </span>
          ) : (
            <span
              data-testid='timeline-tile-responses-value'
              className={VALUE_CLASS}
            >
              {String(responseCount)}
            </span>
          )}
        </div>
      </div>
      <p
        data-testid='timeline-summary-sentence'
        className='text-muted-foreground text-sm'
      >
        {sentence}
      </p>
    </section>
  );
}
