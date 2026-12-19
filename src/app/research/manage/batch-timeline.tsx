'use client';

import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import { usePractitionerPhotos } from '@/services/api/practitioner-photos';
import { useManageStudyCounts } from '@/services/api/research-counts';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { owesFinding } from '@/utils/fhir/researcher-study-status';
import { readFindings, type StudyFinding } from '@/utils/fhir/study-findings';
import { formatBatchDate } from '@/utils/format-batch-date';
import type { ResearchStudy } from 'fhir/r4';
import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import BatchIndexRail from './batch-index-rail';
import BatchRow from './batch-row';
import TimelineSummary from './timeline-summary';

/** Props of the manage-page batch timeline. */
export interface BatchTimelineProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Reference date, yyyy-mm-dd. */
  today: string;
}

const META_CLASS = 'text-muted-foreground text-xs';
const DATE_CLASS = META_CLASS;
const GRID_CLASS = 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-6';

/**
 * Picks the batch the feed opens by default: the open batch, else the batch
 * that still owes a finding, else the first batch.
 *
 * @param study - Study with its batches.
 * @param findings - Findings of the study.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The batch id to expand, or null when the study has no batches.
 */
function actionableBatchId(
  study: ResearchStudyWithBatches,
  findings: readonly StudyFinding[],
  today: string
): string | null {
  const open = study.batches.find(b => b.start <= today && today <= b.end);
  if (open) return open.id;
  const owing = study.batches.find(b => owesFinding(b, findings, today));
  if (owing) return owing.id;
  return study.batches[0]?.id ?? null;
}

/**
 * Collects the author reference of every finding note, so the photo map can be
 * resolved in a single lookup for the whole timeline.
 *
 * @param study - The ResearchStudy holding the notes.
 * @returns Unique author references in note order.
 */
function readAuthorReferences(study: ResearchStudy): string[] {
  const references = new Set<string>();
  for (const note of study.note ?? []) {
    const reference = note.authorReference?.reference;
    if (reference) references.add(reference);
  }
  return [...references];
}

/**
 * Maps every finding author display name to its resolved photo url, keeping
 * only authors whose Practitioner carries a photo.
 *
 * @param study - The ResearchStudy holding the notes.
 * @param photos - Photo url per author reference, or undefined while pending.
 * @returns Author display name to photo url.
 */
function readAuthorPhotos(
  study: ResearchStudy,
  photos: Readonly<Record<string, string | undefined>> | undefined
): Record<string, string> {
  const map: Record<string, string> = {};
  if (!photos) return map;
  for (const note of study.note ?? []) {
    const display = note.authorReference?.display;
    const reference = note.authorReference?.reference;
    if (!display || !reference) continue;
    const url = photos[reference];
    if (url) map[display] = url;
  }
  return map;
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
 * Batches timeline of the manage page: the four-tile summary strip, one row
 * per batch in batch order with its full thread, and the legacy findings
 * without a batch under General. The timeline owns the single open composer,
 * so opening a row prompt collapses any other.
 *
 * @param props - Study and reference date.
 * @returns The batch timeline section.
 */
export default function BatchTimeline({
  study,
  today
}: Readonly<BatchTimelineProps>) {
  const t = useTranslations('research');
  const findings = useMemo(() => readFindings(study.study), [study.study]);
  const [openBatchId, setOpenBatchId] = useState<string | null>(() =>
    actionableBatchId(study, findings, today)
  );
  const [composerBatchId, setComposerBatchId] = useState<string | null>(null);
  const references = useMemo(
    () => readAuthorReferences(study.study),
    [study.study]
  );
  const { data: photos } = usePractitionerPhotos(references);
  const {
    participants: participantCount,
    responses: responseCount,
    batches: batchCounts
  } = useManageStudyCounts(study.study.id, study.batches, today);
  const authorPhotos = useMemo(
    () => readAuthorPhotos(study.study, photos),
    [study.study, photos]
  );
  const byBatch = useMemo(() => {
    const map = new Map<string, StudyFinding[]>();
    for (const finding of findings) {
      if (!finding.batchId) continue;
      const posts = map.get(finding.batchId) ?? [];
      posts.push(finding);
      map.set(finding.batchId, posts);
    }
    return map;
  }, [findings]);
  const legacy = findings.filter(finding => !finding.batchId);

  /**
   * Expands the selected batch, collapsing whichever batch was open before,
   * and closes a composer that belonged to another batch.
   *
   * @param batchId - Batch the researcher selected.
   */
  const selectBatch = (batchId: string) => {
    setOpenBatchId(batchId);
    if (composerBatchId !== batchId) setComposerBatchId(null);
  };

  return (
    <section
      data-testid='batch-timeline'
      className='border-border bg-card flex flex-col gap-4 rounded-lg border p-4'
    >
      <h2 className='text-foreground text-section-title'>
        {t('manage.batches_heading')}
      </h2>
      <TimelineSummary
        study={study}
        today={today}
        participantCount={participantCount}
        responseCount={responseCount}
      />
      <div className={GRID_CLASS}>
        <div className='flex min-w-0 flex-col gap-4'>
          <ol
            data-testid='timeline-batches'
            className='divide-border flex flex-col divide-y [&>li]:py-4'
          >
            {study.batches.map((batch, index) => (
              <BatchRow
                key={batch.id}
                study={study}
                batch={batch}
                index={index}
                today={today}
                posts={byBatch.get(batch.id) ?? []}
                counts={batchCounts.get(batch.id) ?? null}
                authorPhotos={authorPhotos}
                expanded={openBatchId === batch.id}
                onToggle={() => selectBatch(batch.id)}
                composerOpen={composerBatchId === batch.id}
                onComposerOpenChange={open =>
                  setComposerBatchId(open ? batch.id : null)
                }
              />
            ))}
          </ol>
          {legacy.length > 0 ? (
            <div data-testid='timeline-general' className='flex flex-col gap-2'>
              <h3 className='text-foreground text-card-title-sm'>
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
        </div>
        <BatchIndexRail
          batches={study.batches}
          today={today}
          openBatchId={openBatchId}
          onSelect={selectBatch}
        />
      </div>
    </section>
  );
}
