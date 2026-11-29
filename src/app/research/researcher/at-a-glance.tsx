'use client';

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

/**
 * Builds the sub-line for the closing-next tile.
 *
 * @param closing - The open or upcoming batch from `closingNext`.
 * @param locale - Active UI locale used for dates.
 * @param t - Translation function of the research namespace.
 * @returns The days-left, closes-today or next-opens message.
 */
function closingNextSubline(
  closing: ClosingNext,
  locale: ReturnType<typeof useLocale>,
  t: (key: string, values?: Record<string, string | number>) => string
): string {
  if ('opensOn' in closing) {
    return t('glance.next_opens', {
      date: formatBatchDate(closing.opensOn, locale)
    });
  }
  if (closing.daysLeft === 0) {
    return t('glance.closes_today', { title: closing.title });
  }
  return t(pluralKey('glance.days_left', closing.daysLeft), {
    count: closing.daysLeft,
    title: closing.title
  });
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
 * One at-a-glance tile: label, value, optional sub-line and link target.
 *
 * @param props - Test id, label, value, sub-line, link target and classes.
 * @returns The tile element.
 */
function Stat({
  testId,
  label,
  value,
  subline,
  href,
  className
}: Readonly<{
  testId: string;
  label: string;
  value: ReactNode;
  subline?: ReactNode;
  href?: string;
  className?: string;
}>) {
  const content = (
    <>
      <span className='text-muted-foreground text-xs font-bold tracking-wide uppercase'>
        {label}
      </span>
      <span className='text-foreground text-2xl leading-tight font-bold'>
        {value}
      </span>
      {subline === undefined ? null : (
        <span className='text-charcoal-600 text-sm'>{subline}</span>
      )}
    </>
  );

  return (
    <div
      data-testid={testId}
      className={`flex flex-col gap-1 ${className ?? ''}`.trim()}
    >
      {href === undefined ? (
        content
      ) : (
        <Link href={href} className='flex flex-col gap-1'>
          {content}
        </Link>
      )}
    </div>
  );
}

/**
 * Researcher home at-a-glance card: a written summary plus the this-week
 * responses, the batch closing next and the findings still to write. The
 * findings tile links to the oldest study waiting for a finding.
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
  const noResponses = trend.thisWeek === 0 && trend.lastWeek === 0;
  const oldest = owed.oldest;

  return (
    <section
      data-testid='at-a-glance'
      className='border-border bg-card grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-3'
    >
      <p data-testid='glance-summary' className='text-foreground sm:col-span-3'>
        {openSummary} {dueSummary}
      </p>
      <Stat
        testId='glance-this-week'
        label={t('glance.this_week')}
        value={
          noResponses
            ? t('glance.no_responses')
            : t(pluralKey('glance.responses', trend.thisWeek), {
                count: trend.thisWeek
              })
        }
        subline={
          noResponses
            ? undefined
            : trendMessage(trend.thisWeek, trend.lastWeek, t)
        }
      />
      <Stat
        testId='glance-closing-next'
        label={t('glance.closing_next')}
        value={
          closing === null || 'opensOn' in closing
            ? t('glance.nothing_open')
            : formatBatchDate(closing.closesOn, locale)
        }
        subline={
          closing === null ? undefined : closingNextSubline(closing, locale, t)
        }
      />
      <Stat
        testId='glance-findings'
        label={t('glance.findings_to_write')}
        value={owed.count}
        subline={findingsSubline(owed, locale, t)}
        href={oldest === undefined ? undefined : `#study-${oldest.studyId}`}
        className={owed.count > 0 ? 'bg-accent' : undefined}
      />
    </section>
  );
}
