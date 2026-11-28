'use client';

import { useTranslations } from '@/i18n';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { useResearcherDashboard } from '@/services/api/researcher';
import { researcherStudyStatus } from '@/utils/fhir/researcher-study-status';
import { localDateOf } from '@/utils/local-date';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** Props of the researcher home at-a-glance card. */
export interface AtAGlanceProps {
  /** Researcher studies shown on the page. */
  studies: ResearchStudyWithBatches[];
  /** FHIR Practitioner id of the researcher, used by the cached query. */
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
 * One at-a-glance statistic: label and value, optionally wrapped in a link.
 *
 * @param props - Test id, label, value and optional link target.
 * @returns The statistic element.
 */
function Stat({
  testId,
  label,
  value,
  href
}: Readonly<{
  testId: string;
  label: string;
  value: ReactNode;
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
 * Researcher home at-a-glance card: open batches, total participants and the
 * number of studies waiting for a finding. The findings-due stat links to the
 * first finding-due study card.
 *
 * @param props - Studies, practitioner id and reference date.
 * @returns The at-a-glance card element.
 */
export default function AtAGlance({
  studies,
  practitionerId,
  today
}: Readonly<AtAGlanceProps>) {
  const t = useTranslations('research');
  const reference = today ?? localDateOf(new Date().toISOString());
  const { data } = useResearcherDashboard(practitionerId);

  const openBatches = countOpenBatches(studies, reference);
  const participants = data?.totalParticipants ?? 0;
  const dueIds = findingDueStudyIds(studies, reference);
  const firstDueId = dueIds[0];

  return (
    <section
      data-testid='at-a-glance'
      className='border-border bg-card grid grid-cols-1 gap-4 rounded-lg border p-4 sm:grid-cols-3'
    >
      <Stat
        testId='glance-open-batches'
        label={t('glance.open_batches')}
        value={openBatches}
      />
      <Stat
        testId='glance-participants'
        label={t('glance.participants')}
        value={participants}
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
