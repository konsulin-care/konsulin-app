'use client';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import { useResponseTrend } from '@/services/api/research-counts';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import {
  closingNext,
  findingsToWrite,
  openBatchCount,
  type ClosingNext,
  type FindingsToWrite
} from '@/utils/fhir/researcher-glance';
import { formatBatchDate } from '@/utils/format-batch-date';
import { localDateOf } from '@/utils/local-date';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** Props of the researcher home at-a-glance card. */
export interface AtAGlanceProps {
  /** Researcher studies shown on the page. */
  studies: ResearchStudyWithBatches[];
  /** FHIR Practitioner id of the researcher, kept for facade compatibility. */
  practitionerId?: string;
  /** Reference date, yyyy-mm-dd; defaults to today. */
  today?: string;
}

/**
 * Picks the singular `_one` key for a count of one, the base key otherwise.
 *
 * @param base - Message key without the plural suffix.
 * @param count - Count the message describes.
 * @returns The `_one` message key or the base key.
 */
function pluralKey(base: string, count: number): string {
  return count === 1 ? `${base}_one` : base;
}

/**
 * Builds the trend sub-line for the this-week tile.
 *
 * @param thisWeek - Responses this week.
 * @param lastWeek - Responses the previous week.
 * @param t - Translation function of the research namespace.
 * @returns The delta message.
 */
function trendMessage(
  thisWeek: number,
  lastWeek: number,
  t: (key: string, values?: Record<string, string | number>) => string
): string {
  const delta = thisWeek - lastWeek;
  if (delta === 0) return t('glance.delta_same');
  if (delta > 0) return t('glance.delta_up', { count: delta });
  return t('glance.delta_down', { count: delta });
}

/** Direction of the this-week response count against last week. */
type TrendDelta = 'up' | 'down' | 'same';

/** Arrow glyph shown for each trend direction. */
const DELTA_GLYPH: Record<TrendDelta, string> = {
  up: '\u2191',
  down: '\u2193',
  same: '\u2192'
};

/**
 * Compares this week's responses with last week's.
 *
 * @param thisWeek - Responses this week.
 * @param lastWeek - Responses the previous week.
 * @returns The trend direction.
 */
function trendDelta(thisWeek: number, lastWeek: number): TrendDelta {
  if (thisWeek === lastWeek) return 'same';
  return thisWeek > lastWeek ? 'up' : 'down';
}

/**
 * Directional marker next to the this-week count.
 *
 * @param props - The trend direction.
 * @returns The marker element.
 */
function DeltaMarker({ delta }: Readonly<{ delta: TrendDelta }>) {
  const t = useTranslations('research');
  const label = t(`glance.delta_marker_${delta}`);
  return (
    <span
      data-testid='glance-delta'
      data-delta={delta}
      role='img'
      aria-label={label}
      className='ml-1 inline-block align-middle text-base'
    >
      <span aria-hidden='true'>{DELTA_GLYPH[delta]}</span>
    </span>
  );
}

/**
 * Finds the one-based index of the batch that is closing next.
 *
 * @param studies - Researcher studies shown on the page.
 * @param closing - The open batch from `closingNext`.
 * @returns The batch index, or undefined when the batch cannot be matched.
 */
function closingBatchIndex(
  studies: readonly ResearchStudyWithBatches[],
  closing: ClosingNext
): number | undefined {
  if ('opensOn' in closing) return undefined;
  const entry = studies.find(
    study => (study.study.id ?? '') === closing.studyId
  );
  if (entry === undefined) return undefined;
  const index = entry.batches.findIndex(
    batch => batch.end === closing.closesOn
  );
  return index === -1 ? undefined : index + 1;
}

/**
 * Builds the meta line for the closing-next tile.
 *
 * @param closing - The open or upcoming batch from `closingNext`.
 * @param batchIndex - One-based index of the open batch, when known.
 * @param locale - Active UI locale used for dates.
 * @param t - Translation function of the research namespace.
 * @returns The batch-closes or next-opens message.
 */
function closingNextSubline(
  closing: ClosingNext,
  batchIndex: number | undefined,
  locale: ReturnType<typeof useLocale>,
  t: (key: string, values?: Record<string, string | number>) => string
): string {
  if ('opensOn' in closing) {
    return t('glance.next_opens', {
      date: formatBatchDate(closing.opensOn, locale)
    });
  }
  const date = formatBatchDate(closing.closesOn, locale);
  if (batchIndex === undefined) return date;
  return t('glance.batch_closes', { index: batchIndex, date });
}

/**
 * Builds the sub-line for the findings-to-write tile.
 *
 * @param owed - The owed-count summary from `findingsToWrite`.
 * @param locale - Active UI locale used for dates.
 * @param t - Translation function of the research namespace.
 * @returns The all-caught-up or oldest-batch message.
 */
function findingsSubline(
  owed: FindingsToWrite,
  locale: ReturnType<typeof useLocale>,
  t: (key: string, values?: Record<string, string | number>) => string
): string {
  if (owed.count === 0 || owed.oldest === undefined) {
    return t('glance.all_caught_up');
  }
  return t('glance.oldest', {
    index: owed.oldest.batchIndex,
    date: formatBatchDate(owed.oldest.closedOn, locale)
  });
}

/**
 * Builds the this-week tile value, substituting a skeleton while pending.
 *
 * @param pending - Whether the trend batch is still in flight.
 * @param noResponses - Whether both weeks have no responses.
 * @param thisWeek - Responses this week.
 * @param t - Translation function of the research namespace.
 * @returns The value node for the this-week tile.
 */
function thisWeekValue(
  pending: boolean,
  noResponses: boolean,
  thisWeek: number,
  t: (key: string, values?: Record<string, string | number>) => string
): ReactNode {
  if (pending) {
    return (
      <Skeleton data-testid='glance-this-week-skeleton' className='h-7 w-24' />
    );
  }
  if (noResponses) return t('glance.no_responses');
  return t(pluralKey('glance.responses', thisWeek), { count: thisWeek });
}

/**
 * Builds the this-week sub-line, substituting a skeleton while pending.
 *
 * @param pending - Whether the trend batch is still in flight.
 * @param noResponses - Whether both weeks have no responses.
 * @param thisWeek - Responses this week.
 * @param lastWeek - Responses the previous week.
 * @param t - Translation function of the research namespace.
 * @returns The sub-line node, or undefined when there are no responses.
 */
function thisWeekSubline(
  pending: boolean,
  noResponses: boolean,
  thisWeek: number,
  lastWeek: number,
  t: (key: string, values?: Record<string, string | number>) => string
): ReactNode {
  if (pending) {
    return (
      <Skeleton
        data-testid='glance-this-week-subline-skeleton'
        className='h-4 w-28'
      />
    );
  }
  if (noResponses) return undefined;
  return trendMessage(thisWeek, lastWeek, t);
}

/**
 * One quiet metric cell in the at-a-glance strip: label, value and sub-line.
 *
 * @param props - Test id, label, value, sub-line and classes.
 * @returns The metric cell element.
 */
function Stat({
  testId,
  label,
  value,
  subline,
  className,
  muted,
  delta
}: Readonly<{
  testId: string;
  label: string;
  value: ReactNode;
  subline?: ReactNode;
  className?: string;
  muted?: boolean;
  delta?: TrendDelta;
}>) {
  return (
    <div
      data-testid={testId}
      className={`flex flex-col gap-1 p-4 ${className ?? ''}`.trim()}
    >
      <span className='text-muted-foreground text-xs font-bold tracking-wide uppercase'>
        {label}
      </span>
      <span
        data-testid={`${testId}-value`}
        className={
          muted
            ? 'text-muted-foreground text-2xl leading-tight'
            : 'text-foreground text-2xl leading-tight font-bold'
        }
      >
        {value}
        {delta === undefined ? null : <DeltaMarker delta={delta} />}
      </span>
      {subline === undefined ? null : (
        <span className='text-charcoal-600 text-sm'>{subline}</span>
      )}
    </div>
  );
}

/**
 * Researcher home at-a-glance card: the this-week responses, the batch closing
 * next and the findings still to write. The findings cell is the only tinted
 * cell and carries the action that opens the oldest study waiting for a
 * finding. The written summary stays in the DOM for assistive technology.
 *
 * @param props - Studies and reference date.
 * @returns The at-a-glance card element.
 */
export default function AtAGlance({
  studies,
  today
}: Readonly<AtAGlanceProps>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const reference = today ?? localDateOf(new Date().toISOString());

  const openBatches = openBatchCount(studies, reference);
  const owed = findingsToWrite(studies, reference);
  const closing = closingNext(studies, reference);
  const studyIds = studies
    .map(entry => entry.study.id ?? '')
    .filter(id => id !== '');
  const trend = useResponseTrend(studyIds, reference);

  const openSummary = t(pluralKey('glance.summary_open', openBatches), {
    count: openBatches
  });
  const dueSummary =
    owed.count === 0
      ? t('glance.summary_clear')
      : t(pluralKey('glance.summary_due', owed.count), {
          count: owed.count
        });
  const pending = trend.isPending;
  const noResponses = !pending && trend.thisWeek === 0 && trend.lastWeek === 0;
  const delta = trendDelta(trend.thisWeek, trend.lastWeek);
  const hasOpenBatch = closing !== null && !('opensOn' in closing);
  const oldest = owed.oldest;
  const batchIndex =
    closing === null ? undefined : closingBatchIndex(studies, closing);

  return (
    <section
      data-testid='at-a-glance'
      className='border-border bg-card divide-border grid grid-cols-1 divide-y rounded-lg border sm:grid-cols-3 sm:divide-x sm:divide-y-0'
    >
      <Stat
        testId='glance-this-week'
        label={t('glance.this_week')}
        value={thisWeekValue(pending, noResponses, trend.thisWeek, t)}
        muted={noResponses}
        delta={pending || noResponses ? undefined : delta}
        subline={thisWeekSubline(
          pending,
          noResponses,
          trend.thisWeek,
          trend.lastWeek,
          t
        )}
      />
      <Stat
        testId='glance-closing-next'
        label={t('glance.closing_next')}
        value={
          hasOpenBatch && closing !== null
            ? closing.daysLeft
            : t('glance.nothing_open')
        }
        muted={!hasOpenBatch}
        subline={
          closing === null
            ? undefined
            : closingNextSubline(closing, batchIndex, locale, t)
        }
      />
      <div
        data-testid='glance-findings'
        data-status={owed.count > 0 ? 'due' : 'clear'}
        className={`flex flex-col gap-2 p-4 ${
          owed.count > 0 ? 'bg-accent ring-turquoise-deep ring-2' : ''
        }`.trim()}
      >
        <span className='text-muted-foreground text-xs font-bold tracking-wide uppercase'>
          {t('glance.findings_to_write')}
        </span>
        <span className='text-foreground text-2xl leading-tight font-bold'>
          {owed.count}
        </span>
        <span className='text-charcoal-600 text-sm'>
          {findingsSubline(owed, locale, t)}
        </span>
        {oldest === undefined ? null : (
          <Button asChild variant='action' className='self-start'>
            <Link href={`/research/manage?id=${oldest.studyId}`}>
              {t('glance.write_finding')}
            </Link>
          </Button>
        )}
      </div>
      <p data-testid='glance-summary' className='sr-only'>
        {openSummary} {dueSummary}
      </p>
    </section>
  );
}
