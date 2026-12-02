'use client';

import { useTranslations } from '@/i18n';
import { sortBatches, type ResearchBatch } from '@/utils/fhir/research';
import type { QuestionnaireResponse } from 'fhir/r4';
import Link from 'next/link';
import { useMemo } from 'react';

import { completedBatchSummary, formatDay } from './batch-meta';

/** Props for the report hero. */
export interface ReportHeroProps {
  /** Study id; when set the title links to the study page. */
  studyId?: string;
  studyTitle: string;
  /** True when the URL carries ?completed=1 (single thanks line). */
  completed: boolean;
  /** Reference date, yyyy-mm-dd. */
  today: string;
  batches: readonly ResearchBatch[];
  buckets: ReadonlyMap<string, readonly QuestionnaireResponse[]>;
  /** @deprecated Unused; kept so report-view keeps compiling. */
  durationByQuestionnaire?: ReadonlyMap<string, number | null>;
  /** @deprecated Unused; kept so report-view keeps compiling. */
  totalXp?: number;
  /** @deprecated Unused; kept so report-view keeps compiling. */
  isPatient?: boolean;
  /** @deprecated Unused; kept so report-view keeps compiling. */
  latestBatchByQuestionnaire?: ReadonlyMap<string, string>;
}

/**
 * Latest authored date among the responses of one batch, formatted for
 * display.
 *
 * @param responses - Responses bucketed under one batch.
 * @param fallback - Date used when no response carries a valid authored date.
 * @returns The formatted date, e.g. "10 Sep 2026".
 */
function latestAuthoredDate(
  responses: readonly QuestionnaireResponse[],
  fallback: string
): string {
  const latest = responses
    .map(response => response.authored)
    .filter((authored): authored is string => typeof authored === 'string')
    .toSorted((a, b) => a.localeCompare(b))
    .at(-1);
  return formatDay(latest) ?? formatDay(fallback) ?? fallback;
}

/**
 * Report hero: the study title (linked to the study page), one batch status
 * line, and a single thanks line when the batch-completion flag is set.
 *
 * @param props - Study title, study id, completion flag, reference date,
 *   batches, and response buckets.
 * @returns The hero section.
 */
export function ReportHero({
  studyId,
  studyTitle,
  completed,
  today,
  batches,
  buckets
}: Readonly<ReportHeroProps>) {
  const t = useTranslations('common');

  const sorted = useMemo(() => sortBatches([...batches]), [batches]);
  const participatedIds = useMemo(
    () =>
      sorted
        .filter(batch => (buckets.get(batch.id)?.length ?? 0) > 0)
        .map(batch => batch.id),
    [sorted, buckets]
  );
  const summary = useMemo(
    () => completedBatchSummary(sorted, participatedIds, today),
    [sorted, participatedIds, today]
  );

  const date = summary
    ? latestAuthoredDate(buckets.get(summary.batch.id) ?? [], summary.batch.end)
    : null;

  return (
    <section data-testid='report-hero' className='mb-4'>
      <h1
        data-testid='report-study-title'
        className='text-foreground line-clamp-2 text-lg font-bold text-balance md:text-xl'
      >
        {studyId ? (
          <Link href={`/study?id=${studyId}`}>{studyTitle}</Link>
        ) : (
          studyTitle
        )}
      </h1>

      {summary && date && (
        <p
          data-testid='report-status-line'
          className='text-muted-foreground mt-1 text-sm'
        >
          {t('report.status_line', {
            index: summary.index,
            total: batches.length,
            date
          })}
        </p>
      )}

      {completed && summary && (
        <p data-testid='report-thanks' className='text-foreground mt-1 text-sm'>
          {t('report.thanks_batch', { index: summary.index })}
        </p>
      )}
    </section>
  );
}
