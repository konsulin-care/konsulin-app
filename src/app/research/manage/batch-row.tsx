'use client';

import Avatar from '@/components/general/avatar';
import FindingPost from '@/components/research/finding-post';
import { useTranslations } from '@/i18n';
import { useLocale, type Locale } from '@/lib/locale';
import { cn } from '@/lib/utils';
import { useQuestionnaireTitles } from '@/services/api/questionnaire-info';
import type { BatchCounts } from '@/services/api/research-counts';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import type { StudyFinding } from '@/utils/fhir/study-findings';
import { formatBatchDate } from '@/utils/format-batch-date';
import { formatRelativeTime } from '@/utils/format-relative-time';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { ChevronDown } from 'lucide-react';
import { useMemo, useState, type MouseEvent } from 'react';
import BatchFindingComposer from './batch-finding-composer';

/** State of one batch relative to the reference date. */
type BatchState = 'closed' | 'open' | 'upcoming';

const STATE_KEY: Record<BatchState, string> = {
  closed: 'manage.batch_closed',
  open: 'manage.batch_open',
  upcoming: 'manage.batch_upcoming'
};
const META_CLASS = 'text-muted-foreground text-xs';
const CHIP_CLASS =
  'border-border bg-muted text-charcoal-700 rounded-full border px-2 py-0.5 text-xs';
const INTERACTIVE_SELECTOR = 'button, input, textarea, select, a, label';

/** Props of one manage-page batch row. */
export interface BatchRowProps {
  /** Study with its batches and computed metadata. */
  study: ResearchStudyWithBatches;
  /** Batch the row renders. */
  batch: ResearchBatch;
  /** Zero-based position of the batch in the study. */
  index: number;
  /** Reference date, yyyy-mm-dd. */
  today: string;
  /** Findings mapped to this batch, in any order. */
  posts: readonly StudyFinding[];
  /** Counts of this batch, or null when they could not be loaded. */
  counts: BatchCounts | null;
  /** Author photo URLs keyed by author display name, manage side only. */
  authorPhotos?: Readonly<Record<string, string>>;
  /** Whether this row's composer is expanded, owned by the timeline. */
  composerOpen: boolean;
  /** Called when the timeline should expand or collapse this composer. */
  onComposerOpenChange: (open: boolean) => void;
  /** Whether the batch thread is expanded. Defaults to expanded. */
  expanded?: boolean;
  /** Called when the disclosure control toggles the batch thread. */
  onToggle?: () => void;
  /** One-line latest update preview replacing the derived latest post text. */
  preview?: string;
}

/** Classifies a batch relative to the reference date. */
function stateOf(batch: ResearchBatch, today: string): BatchState {
  if (batch.end < today) return 'closed';
  if (batch.start <= today) return 'open';
  return 'upcoming';
}

/** Picks the singular or plural key by count, since the mock has no ICU. */
function countKey(count: number, base: string): string {
  return count === 1 ? `${base}_one` : base;
}

/** Builds up to two initials from an author display name. */
function initialsOf(name: string | undefined): string {
  const parts = (name ?? '').split(/\s+/).filter(Boolean).slice(0, 2);
  return parts.map(part => part.charAt(0).toUpperCase()).join('');
}

/** Questionnaire count chip that reveals every title when opened. */
function QuestionnaireCount({ batch }: Readonly<{ batch: ResearchBatch }>) {
  const t = useTranslations('research');
  const [open, setOpen] = useState(false);
  const { data: titles } = useQuestionnaireTitles(batch.questionnaireIds);
  const resolved = batch.questionnaireIds.map(
    id => titles?.get(id)?.title ?? id
  );
  if (resolved.length === 0) return null;
  return (
    <div className='flex flex-col gap-1'>
      <button
        type='button'
        data-testid='batch-questionnaire-count'
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
        className={cn(CHIP_CLASS, 'w-fit')}
      >
        {t(countKey(resolved.length, 'manage.questionnaires_count'), {
          count: resolved.length
        })}
      </button>
      {open ? (
        <ul
          data-testid='batch-questionnaire-list'
          aria-label={t('manage.questionnaires_list_label')}
          className={cn(META_CLASS, 'flex flex-col gap-0.5')}
        >
          {resolved.map(title => (
            <li key={title}>{title}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** One post of the thread: photo gutter, author name and relative time. */
function PostItem({
  post,
  photoUrl,
  locale,
  hasNext
}: Readonly<{
  post: StudyFinding;
  photoUrl?: string;
  locale: Locale;
  hasNext: boolean;
}>) {
  const t = useTranslations('research');
  const time = formatRelativeTime(post.time, locale);
  return (
    <li data-testid='batch-post'>
      <FindingPost
        body={post.text}
        hasNext={hasNext}
        gutter={
          <Avatar
            photoUrl={photoUrl}
            initials={initialsOf(post.authorName)}
            seed={post.authorName ?? post.time}
            height={40}
            width={40}
          />
        }
        head={
          <>
            {post.authorName ? (
              <span className='text-foreground text-sm font-medium'>
                {post.authorName}
              </span>
            ) : null}
            <span className={META_CLASS}>
              {post.edited ? t('manage.edited_relative', { time }) : time}
            </span>
          </>
        }
      />
    </li>
  );
}

/** Tells whether a click on the row must not toggle the batch. */
function blocksRowToggle(event: MouseEvent<HTMLLIElement>): boolean {
  const insideInteractive =
    event.target instanceof Element &&
    event.target.closest(INTERACTIVE_SELECTOR) !== null;
  return insideInteractive || Boolean(window.getSelection()?.toString());
}

/**
 * One manage-page batch row of the thread feed: a compact header line, the meta
 * line, the questionnaire count control, then the expanded thread with its
 * composer or the latest-update preview for a collapsed closed batch, with the
 * disclosure control centered under the content. A collapsed row toggles from
 * any click outside an interactive descendant or a text selection; an expanded
 * row toggles from the disclosure control only.
 *
 * @param props - Study, batch, posts, counts, photos, composer and accordion state.
 * @returns The batch row element.
 */
export default function BatchRow({
  study,
  batch,
  index,
  today,
  posts,
  counts,
  authorPhotos,
  composerOpen,
  onComposerOpenChange,
  expanded = true,
  onToggle,
  preview
}: Readonly<BatchRowProps>) {
  const t = useTranslations('research');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const state = stateOf(batch, today);
  const ordered = useMemo(
    () => posts.toSorted((a, b) => Date.parse(a.time) - Date.parse(b.time)),
    [posts]
  );
  const latest = ordered.at(-1);
  const daysLeft = Math.max(
    0,
    differenceInCalendarDays(parseISO(batch.end), parseISO(today))
  );
  const period = new Intl.DateTimeFormat(locale === 'id' ? 'id-ID' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).formatRange(parseISO(batch.start), parseISO(batch.end));

  const handleRowClick = (event: MouseEvent<HTMLLIElement>) => {
    if (expanded || blocksRowToggle(event)) return;
    onToggle?.();
  };

  return (
    <li
      data-testid='batch-row'
      data-batch-id={batch.id}
      data-state={state}
      onClick={handleRowClick}
      className={cn('flex flex-col gap-3', !expanded && 'cursor-pointer')}
    >
      <div className='flex min-w-0 flex-wrap items-center gap-2'>
        <span
          data-testid='batch-number'
          className='text-foreground text-sm font-medium'
        >
          {t('batch_number', { index: index + 1 })}
        </span>
        <span data-testid='batch-period' className={META_CLASS}>
          {period}
        </span>
        <span
          data-testid='batch-state-badge'
          data-state={state}
          className={CHIP_CLASS}
        >
          {t(STATE_KEY[state])}
        </span>
      </div>
      <p data-testid='batch-meta' className={META_CLASS}>
        {state === 'upcoming' ? (
          t('researcher_status.upcoming', {
            date: formatBatchDate(batch.start, locale)
          })
        ) : (
          <>
            {counts ? (
              <span data-testid='batch-counts'>
                {t('manage.batch_counts', {
                  responses: counts.responses,
                  completions: counts.completions
                })}
              </span>
            ) : (
              <span role='alert' data-testid='batch-counts-error'>
                {tCommon('error.title')}
              </span>
            )}
            {state === 'open' ? (
              <span data-testid='batch-days-left'>
                ·{' '}
                {t(countKey(daysLeft, 'manage.batch_days_left'), {
                  count: daysLeft
                })}
              </span>
            ) : null}
          </>
        )}
      </p>
      <QuestionnaireCount batch={batch} />
      {!expanded && state === 'closed' && latest ? (
        <p
          data-testid='batch-preview'
          className='text-charcoal-700 batch-preview-mist line-clamp-2 text-sm'
        >
          {preview ?? latest.text}{' '}
          <span className={META_CLASS}>
            ·{' '}
            {t('manage.last_update', {
              time: formatRelativeTime(latest.time, locale)
            })}
          </span>
        </p>
      ) : null}
      {expanded ? (
        <>
          {ordered.length === 0 ? (
            <p className={META_CLASS}>{t('manage.thread_empty')}</p>
          ) : (
            <ol
              id={`batch-thread-${batch.id}`}
              data-testid='batch-thread'
              className='flex flex-col'
            >
              {ordered.map((post, position) => (
                <PostItem
                  key={post.id ?? `${post.time}-${post.text}`}
                  post={post}
                  photoUrl={
                    post.authorName
                      ? authorPhotos?.[post.authorName]
                      : undefined
                  }
                  locale={locale}
                  hasNext={position < ordered.length - 1}
                />
              ))}
            </ol>
          )}
          <BatchFindingComposer
            study={study}
            batch={batch}
            open={composerOpen}
            onOpenChange={onComposerOpenChange}
            completions={counts?.completions}
          />
        </>
      ) : null}
      <button
        type='button'
        data-testid='batch-disclosure'
        aria-expanded={expanded}
        aria-controls={`batch-thread-${batch.id}`}
        aria-label={t('manage.toggle_batch', { index: index + 1 })}
        onClick={onToggle}
        className='text-muted-foreground flex w-full items-center justify-center'
      >
        <ChevronDown
          data-testid='batch-disclosure-chevron'
          aria-hidden='true'
          className={cn(
            'size-4 shrink-0 transition-transform',
            expanded && 'rotate-180'
          )}
        />
      </button>
    </li>
  );
}
