'use client';

import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import {
  useResponseTrend,
  type ResponseTrend
} from '@/services/api/research-counts';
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
import type { ReactNode } from 'react';
import { StudyStatusChip } from './study-status-chip';

/** Props of the researcher home at-a-glance card. */
export interface AtAGlanceProps {
  /** Researcher studies shown on the page. */
  studies: ResearchStudyWithBatches[];
  /** FHIR Practitioner id of the researcher, kept for facade compatibility. */
  practitionerId?: string;
  /** Reference date, yyyy-mm-dd; defaults to today. */
  today?: string;
}

type Translate = (
  key: string,
  values?: Record<string, string | number>
) => string;

/** Direction of the this-week response count against last week. */
type TrendDelta = 'up' | 'down' | 'same';

/** Arrow glyph shown for each trend direction. */
const DELTA_GLYPH: Record<TrendDelta, string> = {
  up: '↑',
  down: '↓',
  same: '→'
};

/** Picks the `_one` key for a count of one, the base key otherwise. */
function pluralKey(base: string, count: number): string {
  return count === 1 ? `${base}_one` : base;
}

/** Builds the trend sub-line for the this-week tile. */
function trendMessage(
  thisWeek: number,
  lastWeek: number,
  t: Translate
): string {
  const delta = thisWeek - lastWeek;
  if (delta === 0) return t('glance.delta_same');
  if (delta > 0) return t('glance.delta_up', { count: delta });
  return t('glance.delta_down', { count: delta });
}

/** Compares this week's responses with last week's. */
function trendDelta(trend: ResponseTrend): TrendDelta {
  if (trend.thisWeek === trend.lastWeek) return 'same';
  return trend.thisWeek > trend.lastWeek ? 'up' : 'down';
}

/** Directional marker next to the this-week count. */
function DeltaMarker({ delta }: Readonly<{ delta: TrendDelta }>) {
  const t = useTranslations('research');
  return (
    <span
      data-testid='glance-delta'
      data-delta={delta}
      role='img'
      aria-label={t(`glance.delta_marker_${delta}`)}
      className='ml-1 inline-block align-middle text-base'
    >
      <span aria-hidden='true'>{DELTA_GLYPH[delta]}</span>
    </span>
  );
}

/** One bar per weekly bucket scaled to the peak; hidden below two active weeks. */
function Sparkline({ weekly }: Readonly<{ weekly: readonly number[] }>) {
  if (weekly.filter(count => count > 0).length < 2) return null;
  const peak = Math.max(...weekly, 1);
  const bars: ReactNode[] = [];
  weekly.forEach(count => {
    bars.push(
      <span
        key={`week-${bars.length}`}
        data-testid='glance-sparkline-bar'
        data-value={count}
        style={{ height: `${Math.round((count / peak) * 100)}%` }}
        className='bg-turquoise-deep w-1.5 rounded-sm'
      />
    );
  });
  return (
    <div
      data-testid='glance-sparkline'
      aria-hidden='true'
      className='mt-1 flex h-8 items-end gap-1'
    >
      {bars}
    </div>
  );
}

type StudyLinesData = { title: string; meta: string };

/** Builds the study title and batch meta lines for the closing-next tile. */
function closingLines(
  closing: ClosingNext,
  studies: readonly ResearchStudyWithBatches[],
  locale: ReturnType<typeof useLocale>,
  t: Translate
): StudyLinesData {
  if ('opensOn' in closing) {
    const date = formatBatchDate(closing.opensOn, locale);
    return {
      title: closing.title,
      meta: t('glance.next_opens', { index: closing.batchIndex, date })
    };
  }
  const index = studies
    .find(study => (study.study.id ?? '') === closing.studyId)
    ?.batches.findIndex(batch => batch.end === closing.closesOn);
  const date = formatBatchDate(closing.closesOn, locale);
  const meta =
    index === undefined || index === -1
      ? date
      : t('glance.batch_closes', { index: index + 1, date });
  return { title: closing.title, meta };
}

/** Value text for the closing-next tile. */
function closingValueText(closing: ClosingNext | null, t: Translate): string {
  if (closing === null || !('daysLeft' in closing))
    return t('glance.nothing_open');
  if (closing.daysLeft === 0) return t('glance.closes_today');
  return t(pluralKey('glance.days_left', closing.daysLeft), {
    count: closing.daysLeft
  });
}

/** Renders a truncated study title over its muted batch meta line. */
function StudyLines({ lines }: Readonly<{ lines: StudyLinesData }>) {
  return (
    <span className='flex min-w-0 flex-col'>
      <span
        data-testid='glance-study-title'
        className='text-charcoal-700 block truncate'
        title={lines.title}
      >
        {lines.title}
      </span>
      <span>{lines.meta}</span>
    </span>
  );
}

/** Builds the oldest-study title and closed-batch lines for the findings tile. */
function findingsLines(
  oldest: NonNullable<FindingsToWrite['oldest']>,
  locale: ReturnType<typeof useLocale>,
  t: Translate
): StudyLinesData {
  return {
    title: t('glance.oldest_title', { title: oldest.title }),
    meta: t('glance.oldest_batch', {
      index: oldest.batchIndex,
      date: formatBatchDate(oldest.closedOn, locale)
    })
  };
}

interface StatProps {
  testId: string;
  label: string;
  value: ReactNode;
  subline?: ReactNode;
  muted?: boolean;
  delta?: TrendDelta;
  sparkline?: ReactNode;
  status?: 'due' | 'clear';
}

/** One quiet metric cell in the at-a-glance strip. */
function Stat(props: Readonly<StatProps>) {
  const valueClass = props.muted
    ? 'text-muted-foreground text-metric tabular-nums'
    : 'text-foreground text-metric tabular-nums';
  return (
    <div
      data-testid={props.testId}
      data-status={props.status}
      className='flex flex-col gap-1 p-4'
    >
      <span className='text-muted-foreground text-xs font-bold tracking-wide uppercase'>
        {props.label}
      </span>
      <span data-testid={`${props.testId}-value`} className={valueClass}>
        {props.value}
        {props.delta === undefined ? null : <DeltaMarker delta={props.delta} />}
      </span>
      {props.sparkline === undefined ? null : props.sparkline}
      {props.subline === undefined ? null : (
        <span className='text-charcoal-600 text-sm'>{props.subline}</span>
      )}
    </div>
  );
}

/** This-week metric cell with pending skeletons and a quiet no-response state. */
function ThisWeekStat({
  trend,
  t
}: Readonly<{ trend: ResponseTrend; t: Translate }>) {
  const pending = trend.isPending;
  const noResponses = !pending && trend.thisWeek === 0 && trend.lastWeek === 0;
  const delta = pending || noResponses ? undefined : trendDelta(trend);
  let value: ReactNode, subline: ReactNode, sparkline: ReactNode;

  if (pending) {
    value = (
      <Skeleton data-testid='glance-this-week-skeleton' className='h-7 w-24' />
    );
    subline = (
      <Skeleton
        data-testid='glance-this-week-subline-skeleton'
        className='h-4 w-28'
      />
    );
  } else if (noResponses) {
    value = t('glance.no_responses');
  } else {
    value = t(pluralKey('glance.responses', trend.thisWeek), {
      count: trend.thisWeek
    });
    subline = trendMessage(trend.thisWeek, trend.lastWeek, t);
    sparkline = <Sparkline weekly={trend.weekly ?? []} />;
  }

  return (
    <Stat
      testId='glance-this-week'
      label={t('glance.this_week')}
      value={value}
      subline={subline}
      sparkline={sparkline}
      muted={noResponses}
      delta={delta}
    />
  );
}

/**
 * Researcher home at-a-glance card with the hidden assistive summary line.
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
  const studyIds = studies.flatMap(({ study }) => (study.id ? [study.id] : []));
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
  const closingValue = closingValueText(closing, t);
  const closingLinesData =
    closing === null ? null : closingLines(closing, studies, locale, t);
  const closingSummaryText =
    closingLinesData === null
      ? t('glance.summary_closing_none')
      : t('glance.summary_closing', {
          detail: `${closingLinesData.title}, ${closingLinesData.meta}`,
          value: closingValue
        });

  return (
    <section
      data-testid='at-a-glance'
      className='border-border bg-card divide-border grid grid-cols-1 divide-y rounded-lg border sm:grid-cols-3 sm:divide-x sm:divide-y-0'
    >
      <ThisWeekStat trend={trend} t={t} />
      <Stat
        testId='glance-closing-next'
        label={t('glance.closing_next')}
        value={closingValue}
        muted={closing === null || !('daysLeft' in closing)}
        subline={
          closingLinesData === null ? undefined : (
            <StudyLines lines={closingLinesData} />
          )
        }
      />
      <Stat
        testId='glance-findings'
        label={t('glance.findings_to_write')}
        value={owed.count}
        muted={owed.count === 0}
        status={owed.count > 0 ? 'due' : 'clear'}
        subline={
          owed.oldest === undefined ? (
            t('glance.all_caught_up')
          ) : (
            <span className='flex flex-col gap-2'>
              <StudyStatusChip
                status={{
                  kind: 'finding-due',
                  batchIndex: owed.oldest.batchIndex
                }}
              />
              <StudyLines lines={findingsLines(owed.oldest, locale, t)} />
            </span>
          )
        }
      />
      <p data-testid='glance-summary' className='sr-only'>
        {openSummary} {dueSummary} {closingSummaryText}
      </p>
    </section>
  );
}
