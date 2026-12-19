'use client';

import Avatar from '@/components/general/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  StudyConflictError,
  usePostFinding
} from '@/services/api/research-findings';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import type { StudyFinding } from '@/utils/fhir/study-findings';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent
} from 'react';
import { toast } from 'react-toastify';

/** Maximum number of words a finding may contain. */
export const MAX_FINDING_WORDS = 100;

/** Props of the per-batch micro-blogging finding composer. */
export interface BatchFindingComposerProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Batch the finding belongs to. */
  batch: ResearchBatch;
  /** Whether the composer is expanded. Omit for backward-compatible inline use. */
  open?: boolean;
  /** Called when the timeline should expand or collapse the composer. */
  onOpenChange?: (open: boolean) => void;
  /** Completion count of the batch, supplied by the row that owns the batch. */
  completions?: number;
  /** Alias for the completion count when the caller names it by input field. */
  participantCount?: number;
  /** Existing finding text to prefill in the legacy inline mode. */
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

/** Picks the singular or plural remaining-words message key.
 *
 * @param count - Remaining word budget.
 * @returns The singular key for one, otherwise the plural key.
 */
function remainingKey(count: number): string {
  return count === 1 ? 'manage.words_remaining_one' : 'manage.words_remaining';
}

/**
 * Builds the initials rendered in the composer prompt avatar.
 *
 * @param name - Author display name, when the study carries one.
 * @returns One or two uppercase initials, or an empty string.
 */
function initialsOf(name: string | undefined): string {
  return (name ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('');
}

/**
 * Per-batch composer that starts as a slim prompt row and expands into an
 * autogrowing markdown textarea. Posting appends a new update to the batch
 * thread; Esc or Cancel collapses the composer without losing the draft.
 *
 * @param props - Study, batch, controlled open state, completion count and the
 * done handler.
 * @returns The collapsed prompt row or the expanded composer.
 */
export default function BatchFindingComposer({
  study,
  batch,
  open,
  onOpenChange,
  completions,
  participantCount,
  finding,
  onDone
}: Readonly<BatchFindingComposerProps>) {
  const t = useTranslations('research');
  const inputId = useId();
  const counterId = `${inputId}-counter`;
  const hintId = `${inputId}-hint`;
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const legacy = open === undefined;
  const [internalOpen, setInternalOpen] = useState(legacy);
  const [text, setText] = useState(finding?.text ?? '');
  const postFinding = usePostFinding();
  const conflict = postFinding.error instanceof StudyConflictError;
  const isOpen = open ?? internalOpen;

  const words = countWords(text);
  const remaining = Math.max(0, MAX_FINDING_WORDS - words);
  const overLimit = words > MAX_FINDING_WORDS;
  const empty = words === 0;
  const author = study.study.principalInvestigator;
  const batchIndex = study.batches.findIndex(item => item.id === batch.id);

  /**
   * Expands or collapses the composer through the controlled callback, or the
   * internal state when the parent does not control it.
   *
   * @param next - Requested open state.
   */
  const setOpen = (next: boolean) => {
    if (onOpenChange) {
      onOpenChange(next);
      return;
    }
    setInternalOpen(next);
  };

  useEffect(() => {
    const element = textareaRef.current;
    if (!isOpen || !element) return;
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  }, [isOpen, text]);

  /**
   * Grows the textarea with its content as the researcher types.
   *
   * @param event - Change event of the textarea.
   */
  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>): void => {
    const element = event.target;
    setText(element.value);
    element.style.height = 'auto';
    element.style.height = `${element.scrollHeight}px`;
  };

  /** Appends the draft as a new finding when it is within the limit. */
  const handlePost = () => {
    if (empty || overLimit) return;
    postFinding.mutate(
      {
        studyId: study.study.id ?? '',
        batchId: batch.id,
        text,
        time: new Date().toISOString(),
        authorReference: author?.reference ?? '',
        authorDisplay: author?.display,
        participantCount: completions ?? participantCount ?? 0,
        mode: 'append'
      },
      {
        onSuccess: () => {
          toast.success(t('finding_composer.posted'));
          setText('');
          setOpen(false);
          onDone?.();
        }
      }
    );
  };

  /**
   * Posts on Cmd/Ctrl plus Enter and collapses on Escape without clearing the
   * draft.
   *
   * @param event - Keyboard event of the textarea.
   */
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      handlePost();
    }
  };

  if (!isOpen) {
    return (
      <button
        type='button'
        data-testid='composer-prompt'
        aria-label={`${t('manage.thread_prompt')} · ${t('batch_number', {
          index: batchIndex + 1
        })}`}
        onClick={() => setOpen(true)}
        className='flex w-full items-center gap-3 text-left'
      >
        <span
          data-testid='composer-prompt-gutter'
          className='bg-muted flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full'
        >
          <Avatar
            initials={initialsOf(author?.display)}
            seed={author?.display ?? batch.id}
            height={40}
            width={40}
          />
        </span>
        <span className='text-muted-foreground grow text-sm'>
          {t('manage.composer_placeholder', { index: batchIndex + 1 })}
        </span>
      </button>
    );
  }

  return (
    <div className='flex flex-col gap-2'>
      {conflict && (
        <p role='alert' className='text-destructive text-sm'>
          {t('finding_composer.conflict')}
        </p>
      )}
      <div className='text-foreground text-sm font-medium'>
        {t('batch_number', { index: batchIndex + 1 })}
      </div>
      <Textarea
        ref={textareaRef}
        id={inputId}
        aria-label={t('finding_composer.text_label')}
        aria-describedby={`${hintId} ${counterId}`}
        aria-invalid={overLimit}
        value={text}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
      />
      <p id={hintId} className='text-muted-foreground text-xs'>
        {t('manage.markdown_hint')}
      </p>
      <div className='flex items-center justify-between gap-2'>
        <p
          id={counterId}
          aria-invalid={overLimit}
          className={cn(
            'text-muted-foreground text-xs',
            overLimit && 'text-destructive font-medium'
          )}
        >
          {t(remainingKey(remaining), { count: remaining })}
        </p>
        <div className='flex items-center gap-2'>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            onClick={() => setOpen(false)}
          >
            {t('manage.cancel')}
          </Button>
          <Button
            type='button'
            size='sm'
            onClick={handlePost}
            disabled={empty || overLimit || postFinding.isPending}
          >
            {legacy ? t('manage.save_finding') : t('manage.post')}
          </Button>
        </div>
      </div>
    </div>
  );
}
