'use client';

import ParticipantProgress from '@/app/research/researcher/participant-progress';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { getResearchTarget } from '@/utils/fhir/research-target';
import { owesFinding } from '@/utils/fhir/researcher-study-status';
import { readFindings } from '@/utils/fhir/study-findings';
import { useMemo } from 'react';

/** Props of the manage-page stat bar. */
export interface TimelineSummaryProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Reference date, yyyy-mm-dd. */
  today: string;
  /** Study-level participant count, or null when unavailable or failed. */
  participantCount: number | null;
  /** Study-level completed response count, or null when unavailable. */
  responseCount: number | null;
}

const BAR_CLASS =
  'grid grid-cols-2 divide-border divide-x divide-y border-border bg-card overflow-hidden rounded-lg border sm:grid-cols-4 sm:divide-y-0';
const ITEM_CLASS = 'flex min-w-0 flex-col gap-0.5 p-3';
const DUE_CLASS = 'bg-destructive/5';
const LABEL_CLASS = 'text-muted-foreground text-xs font-medium';
const VALUE_CLASS = 'text-foreground text-lg font-bold tabular-nums';

/**
 * Stat bar of the manage page: participants, batches, findings and responses
 * as four stat items in one bordered bar. The findings item is accented while
 * a closed batch still owes a finding.
 *
 * @param props - Study, reference date and the two study-level counts.
 * @returns The stat bar element.
 */
export default function TimelineSummary({
  study,
  today,
  participantCount,
  responseCount
}: Readonly<TimelineSummaryProps>) {
  const t = useTranslations('research');
  const tCommon = useTranslations('common');
  const target = getResearchTarget(study.study) ?? 0;
  const findings = useMemo(() => readFindings(study.study), [study.study]);
  const total = study.batches.length;
  const closed = study.batches.filter(b => b.end < today).length;
  const posted = study.batches.filter(b =>
    findings.some(f => f.batchId === b.id)
  ).length;
  const due = study.batches.some(b => owesFinding(b, findings, today));
  const batchesValue = `${closed} / ${total}`;
  const findingsValue = `${posted} / ${total}`;

  return (
    <section data-testid='timeline-summary' className={BAR_CLASS}>
      <div data-testid='timeline-tile-participants' className={ITEM_CLASS}>
        <span className={LABEL_CLASS}>{t('manage.summary_participants')}</span>
        {participantCount === null ? (
          <span role='alert' data-testid='timeline-participants-error'>
            {tCommon('error.title')}
          </span>
        ) : (
          <ParticipantProgress count={participantCount} target={target} />
        )}
      </div>
      <div data-testid='timeline-tile-batches' className={ITEM_CLASS}>
        <span className={LABEL_CLASS}>{t('manage.summary_batches')}</span>
        <span data-testid='timeline-tile-batches-value' className={VALUE_CLASS}>
          {batchesValue}
        </span>
      </div>
      <div
        data-testid='timeline-tile-findings'
        data-due={due ? 'true' : 'false'}
        className={cn(ITEM_CLASS, due && DUE_CLASS)}
      >
        <span className={LABEL_CLASS}>{t('manage.summary_findings')}</span>
        <span
          data-testid='timeline-tile-findings-value'
          className={VALUE_CLASS}
        >
          {findingsValue}
        </span>
      </div>
      <div data-testid='timeline-tile-responses' className={ITEM_CLASS}>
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
    </section>
  );
}
