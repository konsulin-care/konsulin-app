'use client';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import { useBatchCounts } from '@/services/api/research-counts';
import {
  StudyConflictError,
  usePostFinding
} from '@/services/api/research-findings';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import type { StudyFinding } from '@/utils/fhir/study-findings';
import { useId, useState } from 'react';
import { toast } from 'react-toastify';

/** Maximum number of words a finding may contain. */
export const MAX_FINDING_WORDS = 100;

/** Props of the inline per-batch finding composer. */
export interface BatchFindingComposerProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Batch the finding belongs to. */
  batch: ResearchBatch;
  /** Existing finding of the batch, when there is one. */
  finding?: StudyFinding;
  /** Called after the finding was posted successfully. */
  onDone?: () => void;
}

/**
 * Counts words by splitting the trimmed text on whitespace.
 *
 * @param text - Draft finding text.
 * @returns Number of words, zero for blank input.
 */
function countWords(text: string): number {
  const trimmed = text.trim();
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length;
}

/**
 * Inline composer that writes the finding of a single batch: a markdown
 * textarea capped at 100 words, a live counter and a save button.
 *
 * @param props - Study, batch, existing finding and the done handler.
 * @returns The composer element.
 */
export default function BatchFindingComposer({
  study,
  batch,
  finding,
  onDone
}: Readonly<BatchFindingComposerProps>) {
  const t = useTranslations('research');
  const inputId = useId();
  const counterId = `${inputId}-counter`;
  const [text, setText] = useState(finding?.text ?? '');
  const { completions } = useBatchCounts(batch.id);
  const postFinding = usePostFinding();
  const conflict = postFinding.error instanceof StudyConflictError;

  const words = countWords(text);
  const overLimit = words > MAX_FINDING_WORDS;
  const empty = words === 0;
  const author = study.study.principalInvestigator;

  /** Refuses to post while the draft is empty or over the word limit. */
  const handleSave = () => {
    if (empty || overLimit) return;
    postFinding.mutate(
      {
        studyId: study.study.id ?? '',
        batchId: batch.id,
        text,
        time: new Date().toISOString(),
        authorReference: author?.reference ?? '',
        authorDisplay: author?.display,
        participantCount: completions
      },
      {
        onSuccess: () => {
          toast.success(t('finding_composer.posted'));
          onDone?.();
        }
      }
    );
  };

  return (
    <div className='flex flex-col gap-2'>
      {conflict && (
        <p role='alert' className='text-destructive text-sm'>
          {t('finding_composer.conflict')}
        </p>
      )}
      <Textarea
        id={inputId}
        aria-label={t('finding_composer.text_label')}
        aria-describedby={counterId}
        aria-invalid={overLimit}
        value={text}
        onChange={event => setText(event.target.value)}
      />
      <div className='flex items-center justify-between gap-2'>
        <p
          id={counterId}
          aria-invalid={overLimit}
          className={cn(
            'text-muted-foreground text-xs',
            overLimit && 'text-destructive font-medium'
          )}
        >
          {t('manage.word_count', { count: words })}
        </p>
        <Button
          type='button'
          size='sm'
          onClick={handleSave}
          disabled={empty || overLimit || postFinding.isPending}
        >
          {t('manage.save_finding')}
        </Button>
      </div>
    </div>
  );
}
