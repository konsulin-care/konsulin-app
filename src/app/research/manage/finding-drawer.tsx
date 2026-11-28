'use client';

import AppDrawer from '@/components/ui/app-drawer';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import { useBatchParticipantCount } from '@/services/api/research-counts';
import {
  StudyConflictError,
  usePostFinding
} from '@/services/api/research-findings';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import { readFindings, type StudyFinding } from '@/utils/fhir/study-findings';
import { formatBatchDate } from '@/utils/format-batch-date';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';

/** Props of the manage-page finding drawer. */
export interface FindingDrawerProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Whether the drawer is visible. */
  open: boolean;
  /** Called when the drawer is dismissed or the finding is saved. */
  onClose: () => void;
  /** Preselected batch id, e.g. the row a researcher clicked. */
  batchId?: string;
  /** Reference date, yyyy-mm-dd. */
  today: string;
}

/**
 * Lists the batches that have already started, earliest first.
 *
 * @param batches - All batches of the study.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Started batches sorted by start date.
 */
function startedBatches(
  batches: readonly ResearchBatch[],
  today: string
): ResearchBatch[] {
  return batches
    .filter(batch => batch.start <= today)
    .toSorted((a, b) => a.start.localeCompare(b.start));
}

/**
 * Indexes the findings by batch id; legacy findings without a batch are out.
 *
 * @param findings - Findings read from the study notes.
 * @returns Map of batch id to its finding.
 */
function findingsByBatch(
  findings: readonly StudyFinding[]
): Map<string, StudyFinding> {
  const map = new Map<string, StudyFinding>();
  for (const finding of findings) {
    if (finding.batchId) map.set(finding.batchId, finding);
  }
  return map;
}

/**
 * Picks the batch the drawer starts on: the requested batch, else the earliest
 * closed batch without a finding, else the open batch.
 *
 * @param batches - Started batches, earliest first.
 * @param byBatch - Findings indexed by batch id.
 * @param today - Reference date, yyyy-mm-dd.
 * @param requested - Batch id requested by the caller.
 * @returns The default batch id, or null when no batch has started.
 */
function defaultBatchId(
  batches: readonly ResearchBatch[],
  byBatch: ReadonlyMap<string, StudyFinding>,
  today: string,
  requested?: string
): string | null {
  if (requested && batches.some(batch => batch.id === requested)) {
    return requested;
  }
  const closedWithoutFinding = batches.find(
    batch => batch.end < today && !byBatch.has(batch.id)
  );
  if (closedWithoutFinding) return closedWithoutFinding.id;
  const open = batches.find(batch => batch.end >= today);
  return open?.id ?? batches[0]?.id ?? null;
}

/**
 * One radio option of the batch picker.
 *
 * @param props - Batch and its position in the started batch list.
 * @returns The labelled radio row.
 */
function BatchOption({
  batch,
  index
}: Readonly<{ batch: ResearchBatch; index: number }>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const label = t('batch_number', { index: index + 1 });
  const range = `${formatBatchDate(batch.start, locale)} – ${formatBatchDate(batch.end, locale)}`;
  const id = `finding-batch-${batch.id}`;

  return (
    <div className='flex items-center gap-2'>
      <RadioGroupItem
        id={id}
        value={batch.id}
        aria-label={`${label} ${range}`}
      />
      <Label htmlFor={id} className='font-normal'>
        {`${label} · ${range}`}
      </Label>
    </div>
  );
}

/**
 * Manage-page finding drawer: pick a batch, write its finding and post or
 * update it. Prefills the batch's existing finding and participant count.
 *
 * @param props - Study, open state, close handler, preselected batch and the
 * reference date.
 * @returns The finding drawer element.
 */
export default function FindingDrawer({
  study,
  open,
  onClose,
  batchId,
  today
}: Readonly<FindingDrawerProps>) {
  const t = useTranslations('research');
  const findings = useMemo(
    () => findingsByBatch(readFindings(study.study)),
    [study.study]
  );
  const batches = useMemo(
    () => startedBatches(study.batches, today),
    [study.batches, today]
  );
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    defaultBatchId(batches, findings, today, batchId)
  );

  const selected = batches.find(batch => batch.id === selectedId) ?? null;
  const selectedFinding = selected ? findings.get(selected.id) : undefined;
  const { data: batchCount } = useBatchParticipantCount(selected);
  const [text, setText] = useState(selectedFinding?.text ?? '');
  const [countOverride, setCountOverride] = useState<string | null>(null);
  const postFinding = usePostFinding();
  const conflict = postFinding.error instanceof StudyConflictError;

  // Reopening or switching the target batch resets the picker to its default.
  useEffect(() => {
    if (!open) return;
    setSelectedId(defaultBatchId(batches, findings, today, batchId));
  }, [open, batchId, batches, findings, today]);

  // Keep the draft in sync with whichever batch is selected.
  useEffect(() => {
    setText(selectedFinding?.text ?? '');
    setCountOverride(null);
  }, [selectedId, selectedFinding]);

  const prefilledCount = selectedFinding?.participantCount ?? batchCount;
  const countValue =
    countOverride ??
    (prefilledCount === undefined ? '' : String(prefilledCount));

  const handleSubmit = () => {
    if (!selected) return;
    const parsedCount = Number.parseInt(countValue, 10);
    postFinding.mutate(
      {
        studyId: study.study.id ?? '',
        batchId: selected.id,
        text,
        time: new Date().toISOString(),
        authorReference: study.study.principalInvestigator?.reference ?? '',
        authorDisplay: study.study.principalInvestigator?.display,
        participantCount: Number.isNaN(parsedCount) ? undefined : parsedCount
      },
      {
        onSuccess: () => {
          toast.success(t('finding_composer.posted'));
          onClose();
        }
      }
    );
  };

  return (
    <AppDrawer
      open={open}
      onClose={onClose}
      title={
        selectedFinding
          ? t('finding_drawer.edit_title')
          : t('finding_drawer.title')
      }
      ctaLabel={
        selectedFinding ? t('finding_drawer.save') : t('finding_drawer.submit')
      }
      onCtaClick={handleSubmit}
      ctaDisabled={text.trim() === '' || postFinding.isPending}
      ctaLoading={postFinding.isPending}
    >
      <div className='flex flex-col gap-4'>
        {conflict && (
          <p role='alert' className='text-destructive text-sm'>
            {t('finding_composer.conflict')}
          </p>
        )}
        <div className='flex flex-col gap-2'>
          <Label>{t('finding_drawer.batch_label')}</Label>
          <RadioGroup
            value={selectedId ?? undefined}
            onValueChange={setSelectedId}
          >
            {batches.map((batch, index) => (
              <BatchOption key={batch.id} batch={batch} index={index} />
            ))}
          </RadioGroup>
        </div>
        <div className='flex flex-col gap-2'>
          <Label htmlFor='finding-drawer-text'>
            {t('finding_composer.text_label')}
          </Label>
          <Textarea
            id='finding-drawer-text'
            value={text}
            onChange={event => setText(event.target.value)}
          />
          <p className='text-muted-foreground text-xs'>
            {t('finding_drawer.markdown_hint')}
          </p>
        </div>
        <div className='flex flex-col gap-2'>
          <Label htmlFor='finding-drawer-count'>
            {t('finding_composer.count_label')}
          </Label>
          <Input
            id='finding-drawer-count'
            type='number'
            min={0}
            value={countValue}
            onChange={event => setCountOverride(event.target.value)}
          />
        </div>
      </div>
    </AppDrawer>
  );
}
