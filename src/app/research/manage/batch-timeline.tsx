'use client';

import ParticipantProgress from '@/app/research/researcher/participant-progress';
import { Button } from '@/components/ui/button';
import { useTranslations } from '@/i18n';
import { useLocale, type Locale } from '@/lib/locale';
import {
  useBatchCounts,
  useStudyParticipantCount
} from '@/services/api/research-counts';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import { getResearchTarget } from '@/utils/fhir/research-target';
import { readFindings, type StudyFinding } from '@/utils/fhir/study-findings';
import { formatBatchDate } from '@/utils/format-batch-date';
import { parseISO } from 'date-fns';
import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import BatchFindingComposer from './batch-finding-composer';

/** Props of the manage-page batch timeline. */
export interface BatchTimelineProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Reference date, yyyy-mm-dd. */
  today: string;
}

/** State of one batch relative to the reference date. */
type BatchState = 'closed' | 'open' | 'upcoming';

const STATE_KEY: Record<BatchState, string> = {
  closed: 'manage.batch_closed',
  open: 'manage.batch_open',
  upcoming: 'manage.batch_upcoming'
};
const ROW_CLASS = 'border-border flex flex-col gap-2 rounded-lg border p-3';
const META_CLASS = 'text-muted-foreground text-xs';
const DATE_CLASS = META_CLASS;
const PERIOD_FORMAT: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
};
const INTL_LOCALES: Record<Locale, string> = {
  en: 'en-GB',
  id: 'id-ID'
};

/**
 * Formats a batch period as a single localized date range.
 *
 * @param start - Inclusive period start, yyyy-mm-dd.
 * @param end - Inclusive period end, yyyy-mm-dd.
 * @param locale - Active UI locale.
 * @returns The formatted date range for the locale.
 */
function formatBatchPeriod(start: string, end: string, locale: Locale): string {
  return new Intl.DateTimeFormat(
    INTL_LOCALES[locale],
    PERIOD_FORMAT
  ).formatRange(parseISO(start), parseISO(end));
}

/**
 * Classifies a batch relative to the reference date.
 *
 * @param batch - The batch to classify.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Closed, open, or upcoming.
 */
function stateOf(batch: ResearchBatch, today: string): BatchState {
  if (batch.end < today) return 'closed';
  if (batch.start <= today) return 'open';
  return 'upcoming';
}

/**
 * Picks the singular or plural message key by count, since the translation
 * mock does not interpolate ICU plurals.
 *
 * @param count - The number the message describes.
 * @param base - Message key without the plural suffix.
 * @returns The `_one` key for a count of one, otherwise the base key.
 */
function countKey(count: number, base: string): string {
  return count === 1 ? `${base}_one` : base;
}

/**
 * Renders finding markdown plus its posted or edited date line.
 *
 * @param props - The finding to render.
 * @returns The finding body element.
 */
function FindingBody({ finding }: Readonly<{ finding: StudyFinding }>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const date = formatBatchDate(finding.time, locale);

  return (
    <div className='flex flex-col gap-1'>
      <div data-testid='timeline-finding' className='text-charcoal-700 text-sm'>
        <ReactMarkdown>{finding.text}</ReactMarkdown>
      </div>
      <p className={DATE_CLASS}>
        {finding.edited
          ? t('manage.edited_at', { date })
          : t('manage.posted_on', { date })}
      </p>
    </div>
  );
}

/**
 * Finding block under one batch row: the mapped finding with its edit button,
 * or the empty state with its inline composer. Pressing edit swaps the
 * finding for the composer prefilled with its text; saving returns to read
 * mode. Upcoming batches get no composer.
 *
 * @param props - Study, batch, its state and the mapped finding.
 * @returns The finding block element.
 */
function BatchFinding({
  study,
  batch,
  state,
  finding
}: Readonly<{
  study: ResearchStudyWithBatches;
  batch: ResearchBatch;
  state: BatchState;
  finding: StudyFinding | undefined;
}>) {
  const t = useTranslations('research');
  const [editing, setEditing] = useState(false);

  if (finding && !editing) {
    return (
      <div className='flex flex-col gap-2'>
        <FindingBody finding={finding} />
        {state === 'upcoming' ? null : (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='w-fit'
            onClick={() => setEditing(true)}
          >
            {t('manage.edit_finding')}
          </Button>
        )}
      </div>
    );
  }

  if (finding && editing) {
    return (
      <BatchFindingComposer
        study={study}
        batch={batch}
        finding={finding}
        onDone={() => setEditing(false)}
      />
    );
  }

  return (
    <div className='flex flex-col gap-2'>
      <p className={META_CLASS}>{t('manage.no_finding')}</p>
      {state === 'upcoming' ? null : (
        <BatchFindingComposer study={study} batch={batch} />
      )}
    </div>
  );
}

/**
 * One timeline row: number, date range, state, response count when the batch
 * has started, and the batch finding below.
 *
 * @param props - Study, batch, its position, the reference date and its
 * finding.
 * @returns The timeline row element.
 */
function TimelineRow({
  study,
  batch,
  index,
  today,
  finding
}: Readonly<{
  study: ResearchStudyWithBatches;
  batch: ResearchBatch;
  index: number;
  today: string;
  finding: StudyFinding | undefined;
}>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const state = stateOf(batch, today);
  const started = batch.start <= today;
  const { responses, completions } = useBatchCounts(
    started ? batch.id : undefined
  );

  return (
    <li
      data-testid='timeline-batch'
      data-batch-id={batch.id}
      data-state={state}
      className={ROW_CLASS}
    >
      <div className='flex flex-wrap items-baseline justify-between gap-2'>
        <span className='text-foreground text-sm font-medium'>
          {t('batch_number', { index: index + 1 })}
        </span>
        <span className={DATE_CLASS}>
          {formatBatchPeriod(batch.start, batch.end, locale)}
        </span>
        <span className='text-charcoal-700 text-xs'>{t(STATE_KEY[state])}</span>
        {started ? (
          <span data-testid='timeline-responses' className={META_CLASS}>
            {t('manage.batch_counts', { responses, completions })}
          </span>
        ) : null}
      </div>
      <BatchFinding
        study={study}
        batch={batch}
        state={state}
        finding={finding}
      />
    </li>
  );
}

/**
 * Batches timeline of the manage page: a summary strip with participant
 * progress, batch count and findings posted, one row per batch with its
 * finding, and the legacy findings without a batch under General.
 *
 * @param props - Study and reference date.
 * @returns The batch timeline section.
 */
export default function BatchTimeline({
  study,
  today
}: Readonly<BatchTimelineProps>) {
  const t = useTranslations('research');
  const target = getResearchTarget(study.study) ?? 0;
  const { data: participantCount } = useStudyParticipantCount(study.study.id);
  const findings = useMemo(() => readFindings(study.study), [study.study]);
  const byBatch = useMemo(() => {
    const map = new Map<string, StudyFinding>();
    for (const finding of findings) {
      if (finding.batchId) map.set(finding.batchId, finding);
    }
    return map;
  }, [findings]);
  const legacy = findings.filter(finding => !finding.batchId);
  const batchCount = study.batches.length;
  const posted = study.batches.filter(batch => byBatch.has(batch.id)).length;

  return (
    <section
      data-testid='batch-timeline'
      className='border-border bg-card flex flex-col gap-4 rounded-lg border p-4'
    >
      <h2 className='text-foreground text-base font-bold'>
        {t('manage.batches_heading')}
      </h2>
      <div
        data-testid='timeline-summary'
        className='border-border flex flex-col gap-2 border-b pb-3'
      >
        <ParticipantProgress count={participantCount ?? 0} target={target} />
        <p data-testid='timeline-batch-count' className={META_CLASS}>
          {t(countKey(batchCount, 'manage.batch_count'), { count: batchCount })}
        </p>
        <p data-testid='timeline-findings-count' className={META_CLASS}>
          {t('researcher_card.findings', { posted, total: batchCount })}
        </p>
      </div>
      <ol data-testid='timeline-batches' className='flex flex-col gap-3'>
        {study.batches.map((batch, index) => (
          <TimelineRow
            key={batch.id}
            study={study}
            batch={batch}
            index={index}
            today={today}
            finding={byBatch.get(batch.id)}
          />
        ))}
      </ol>
      {legacy.length > 0 ? (
        <div data-testid='timeline-general' className='flex flex-col gap-2'>
          <h3 className='text-foreground text-sm font-bold'>
            {t('manage.general')}
          </h3>
          <ul className='flex flex-col gap-2'>
            {legacy.map(finding => (
              <li
                key={`${finding.time}-${finding.text}`}
                data-testid='timeline-legacy-finding'
              >
                <FindingBody finding={finding} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
