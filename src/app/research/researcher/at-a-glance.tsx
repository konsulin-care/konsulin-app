'use client';

import { Button } from '@/components/ui/button';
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
  if (closing === null || !('daysLeft' in closing)) {
    return t('glance.nothing_open');
  }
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

/** Builds the sub-line for the findings-to-write tile. */
function findingsSubline(
  owed: FindingsToWrite,
  locale: ReturnType<typeof useLocale>,
  t: Translate
): string {
  if (owed.count === 0 || owed.oldest === undefined) {
    return t('glance.all_caught_up');
  }
  return t('glance.oldest', {
    index: owed.oldest.batchIndex,
    date: formatBatchDate(owed.oldest.closedOn, locale)
  });
}

/** One quiet metric cell in the at-a-glance strip. */
function Stat({
  testId,
  label,
  value,
  subline,
  muted,
  delta,
  sparkline
}: Readonly<{
  testId: string;
  label: string;
  value: ReactNode;
  subline?: ReactNode;
  muted?: boolean;
  delta?: TrendDelta;
  sparkline?: ReactNode;
}>) {
  const valueClass = muted
    ? 'text-muted-foreground text-metric tabular-nums'
    : 'text-foreground text-metric tabular-nums';
  return (
    <div data-testid={testId} className='flex flex-col gap-1 p-4'>
      <span className='text-muted-foreground text-xs font-bold tracking-wide uppercase'>
        {label}
      </span>
      <span data-testid={`${testId}-value`} className={valueClass}>
        {value}
        {delta === undefined ? null : <DeltaMarker delta={delta} />}
      </span>
      {sparkline === undefined ? null : sparkline}
      {subline === undefined ? null : (
        <span className='text-charcoal-600 text-sm'>{subline}</span>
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
  const studyIds = studies.flatMap(({ study }) =>
    study.id === undefined || study.id === '' ? [] : [study.id]
  );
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
  const due = owed.count > 0;
  const closingValue = closingValueText(closing, t);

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
          closing === null ? undefined : (
            <StudyLines lines={closingLines(closing, studies, locale, t)} />
          )
        }
      />
      <div
        data-testid='glance-findings'
        data-status={due ? 'due' : 'clear'}
        className={[
          'flex flex-col gap-2 p-4',
          due ? 'bg-accent ring-turquoise-deep ring-2' : ''
        ].join(' ')}
      >
        <span className='text-muted-foreground text-xs font-bold tracking-wide uppercase'>
          {t('glance.findings_to_write')}
        </span>
        <span className='text-foreground text-metric tabular-nums'>
          {owed.count}
        </span>
        <span className='text-charcoal-600 text-sm'>
          {findingsSubline(owed, locale, t)}
        </span>
        {owed.oldest === undefined ? null : (
          <Button asChild variant='action' className='self-start'>
            <Link href={`/research/manage?id=${owed.oldest.studyId}`}>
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
