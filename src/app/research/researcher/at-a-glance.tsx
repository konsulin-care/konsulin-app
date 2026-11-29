'use client';

import { useTranslations } from '@/i18n';
import { useResponseTrend } from '@/services/api/research-counts';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { researcherStudyStatus } from '@/utils/fhir/researcher-study-status';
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
 * Counts batches that span the reference date across all studies.
 *
 * @param studies - Researcher studies with their batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Number of open batches.
 */
function countOpenBatches(
  studies: readonly ResearchStudyWithBatches[],
  today: string
): number {
  return studies.reduce(
    (total, entry) =>
      total +
      entry.batches.filter(batch => batch.start <= today && today <= batch.end)
        .length,
    0
  );
}

/**
 * Finds the ids of studies whose status is finding-due, in page order.
 *
 * @param studies - Researcher studies with their batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Ids of the finding-due studies.
 */
function findingDueStudyIds(
  studies: readonly ResearchStudyWithBatches[],
  today: string
): string[] {
  return studies
    .filter(
      entry =>
        researcherStudyStatus(entry.study, entry.batches, today).kind ===
        'finding-due'
    )
    .map(entry => entry.study.id ?? '');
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
 * One at-a-glance tile: label, value, optional sub-line and link target.
 *
 * @param props - Test id, label, value, sub-line and optional link target.
 * @returns The tile element.
 */
function Stat({
  testId,
  label,
  value,
  subline,
  href
}: Readonly<{
  testId: string;
  label: string;
  value: ReactNode;
  subline?: ReactNode;
  href?: string;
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
    <div data-testid={testId} className='flex flex-col gap-1'>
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
 * responses and the number of studies waiting for a finding. The findings-due
 * tile links to the first finding-due study card.
 *
 * @param props - Studies and reference date.
 * @returns The at-a-glance card element.
 */
export default function AtAGlance({
  studies,
  today
}: Readonly<AtAGlanceProps>) {
  const t = useTranslations('research');
  const reference = today ?? localDateOf(new Date().toISOString());

  const openBatches = countOpenBatches(studies, reference);
  const dueIds = findingDueStudyIds(studies, reference);
  const firstDueId = dueIds[0];
  const studyIds = studies
    .map(entry => entry.study.id ?? '')
    .filter(id => id !== '');
  const trend = useResponseTrend(studyIds, reference);

  const openSummary = t(pluralKey('glance.summary_open', openBatches), {
    count: openBatches
  });
  const dueSummary =
    dueIds.length === 0
      ? t('glance.summary_clear')
      : t(pluralKey('glance.summary_due', dueIds.length), {
          count: dueIds.length
        });
  const noResponses = trend.thisWeek === 0 && trend.lastWeek === 0;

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
        testId='glance-findings-due'
        label={t('glance.findings_due')}
        value={dueIds.length}
        href={firstDueId === undefined ? undefined : `#study-${firstDueId}`}
      />
    </section>
  );
}
