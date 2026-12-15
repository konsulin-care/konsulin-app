'use client';

import Avatar from '@/components/general/avatar';
import FindingPost from '@/components/research/finding-post';
import { useTranslations } from '@/i18n';
import { useLocale, type Locale } from '@/lib/locale';
import { useQuestionnaireTitles } from '@/services/api/questionnaire-info';
import type { BatchCounts } from '@/services/api/research-counts';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import type { StudyFinding } from '@/utils/fhir/study-findings';
import { formatBatchDate } from '@/utils/format-batch-date';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { useMemo } from 'react';
import BatchFindingComposer from './batch-finding-composer';

/** State of one batch relative to the reference date. */
type BatchState = 'closed' | 'open' | 'upcoming';

const STATE_KEY: Record<BatchState, string> = {
  closed: 'manage.batch_closed',
  open: 'manage.batch_open',
  upcoming: 'manage.batch_upcoming'
};
const ROW_CLASS = 'border-border flex flex-col gap-3 rounded-lg border p-3';
const META_CLASS = 'text-muted-foreground text-xs';
const CHIP_CLASS =
  'border-border bg-muted text-charcoal-700 rounded-full border px-2 py-0.5 text-xs';
const PERIOD_FORMAT: Intl.DateTimeFormatOptions = {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
};
const INTL_LOCALES: Record<Locale, string> = {
  en: 'en-GB',
  id: 'id-ID'
};
/** Number of questionnaire chips shown before collapsing into a +N chip. */
const VISIBLE_CHIP_COUNT = 2;
/** Gutter avatar edge in pixels. */
const AVATAR_SIZE = 40;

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
}

/**
 * Formats a batch period as a single localized date range.
 *
 * @param start - Inclusive period start, yyyy-mm-dd.
 * @param end - Inclusive period end, yyyy-mm-dd.
 * @param locale - Active UI locale.
 * @returns The formatted date range for the locale.
 */
function formatBatchPeriod(start: string, end: string, locale: Locale): string {
  return new Intl.DateTimeFormat(
    INTL_LOCALES[locale],
    PERIOD_FORMAT
  ).formatRange(parseISO(start), parseISO(end));
}

/**
 * Classifies a batch relative to the reference date.
 *
 * @param batch - The batch to classify.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Closed, open, or upcoming.
 */
function stateOf(batch: ResearchBatch, today: string): BatchState {
  if (batch.end < today) return 'closed';
  if (batch.start <= today) return 'open';
  return 'upcoming';
}

/**
 * Picks the singular or plural message key by count, since the translation
 * mock does not interpolate ICU plurals.
 *
 * @param count - The number the message describes.
 * @param base - Message key without the plural suffix.
 * @returns The `_one` key for a count of one, otherwise the base key.
 */
function countKey(count: number, base: string): string {
  return count === 1 ? `${base}_one` : base;
}

/**
 * Builds up to two initials from an author display name.
 *
 * @param name - Author display name, when the finding carries one.
 * @returns One or two uppercase initials, or an empty string.
 */
function initialsOf(name: string | undefined): string {
  if (!name) return '';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part.charAt(0).toUpperCase())
    .join('');
}

/**
 * Header group of the row: the batch number over its period on the left and
 * the state badge on the right.
 *
 * @param props - Batch, index, state and the active locale.
 * @returns The two-group header element.
 */
function BatchHeaderGroup({
  batch,
  index,
  state,
  locale
}: Readonly<{
  batch: ResearchBatch;
  index: number;
  state: BatchState;
  locale: Locale;
}>) {
  const t = useTranslations('research');

  return (
    <div className='flex items-start justify-between gap-2'>
      <div className='flex flex-col gap-0.5'>
        <span
          data-testid='batch-number'
          className='text-foreground text-sm font-medium'
        >
          {t('batch_number', { index: index + 1 })}
        </span>
        <span data-testid='batch-period' className={META_CLASS}>
          {formatBatchPeriod(batch.start, batch.end, locale)}
        </span>
      </div>
      <span
        data-testid='batch-state-badge'
        data-state={state}
        className={CHIP_CLASS}
      >
        {t(STATE_KEY[state])}
      </span>
    </div>
  );
}

/**
 * Left-aligned meta line: responses and finished counts for a started batch,
 * plus the days left or the opening date for an upcoming batch.
 *
 * @param props - State, counts and the schedule facts to render.
 * @returns The meta line element or null when the batch has not started.
 */
function BatchMetaLine({
  state,
  batch,
  today,
  counts,
  locale
}: Readonly<{
  state: BatchState;
  batch: ResearchBatch;
  today: string;
  counts: BatchCounts | null;
  locale: Locale;
}>) {
  const t = useTranslations('research');
  const tCommon = useTranslations('common');

  if (state === 'upcoming') {
    return (
      <p data-testid='batch-meta' className={META_CLASS}>
        {t('researcher_status.upcoming', {
          date: formatBatchDate(batch.start, locale)
        })}
      </p>
    );
  }

  const daysLeft = Math.max(
    0,
    differenceInCalendarDays(parseISO(batch.end), parseISO(today))
  );

  return (
    <p data-testid='batch-meta' className={META_CLASS}>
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
          {t(countKey(daysLeft, 'manage.batch_days_left'), { count: daysLeft })}
        </span>
      ) : null}
    </p>
  );
}

/**
 * Questionnaire title chips: the first two titles, collapsed into a +N chip
 * whose tooltip lists every title when the batch has more.
 *
 * @param props - Questionnaire ids of the batch.
 * @returns The chip list element, or null when the batch has none.
 */
function QuestionnaireChips({ batch }: Readonly<{ batch: ResearchBatch }>) {
  const t = useTranslations('research');
  const { data: titles } = useQuestionnaireTitles(batch.questionnaireIds);
  const resolved = useMemo(
    () => batch.questionnaireIds.map(id => titles?.get(id)?.title ?? id),
    [batch.questionnaireIds, titles]
  );

  if (resolved.length === 0) return null;
  const visible = resolved.slice(0, VISIBLE_CHIP_COUNT);
  const hidden = resolved.slice(VISIBLE_CHIP_COUNT);

  return (
    <div data-testid='batch-questionnaires' className='flex flex-wrap gap-1'>
      {visible.map(title => (
        <span
          key={title}
          data-testid='batch-questionnaire-chip'
          className={CHIP_CLASS}
        >
          {title}
        </span>
      ))}
      {hidden.length > 0 ? (
        <span
          data-testid='batch-questionnaire-more'
          title={resolved.join(' · ')}
          aria-label={resolved.join(' · ')}
          className={CHIP_CLASS}
        >
          {t('manage.more_questionnaires', { count: hidden.length })}
        </span>
      ) : null}
    </div>
  );
}

/**
 * One post of the batch thread rendered through the shared post grammar,
 * with the author photo and the posted or edited date on the manage side.
 *
 * @param props - Post, gutter photo and the active locale.
 * @returns The thread list item.
 */
function BatchPost({
  post,
  photoUrl,
  locale
}: Readonly<{
  post: StudyFinding;
  photoUrl?: string;
  locale: Locale;
}>) {
  const t = useTranslations('research');
  const date = formatBatchDate(post.time, locale);

  return (
    <li data-testid='batch-post'>
      <FindingPost
        body={post.text}
        gutter={
          <Avatar
            photoUrl={photoUrl}
            initials={initialsOf(post.authorName)}
            seed={post.authorName ?? post.time}
            height={AVATAR_SIZE}
            width={AVATAR_SIZE}
          />
        }
        head={
          post.authorName ? (
            <span className='text-foreground text-sm font-medium'>
              {post.authorName}
            </span>
          ) : null
        }
        footer={
          post.edited
            ? t('manage.edited_at', { date })
            : t('manage.posted_on', { date })
        }
      />
    </li>
  );
}

/**
 * One manage-page batch row: identity header, state badge, meta line,
 * questionnaire chips, the batch thread in chronological order and the
 * controlled composer prompt at the end of the thread. The row owns the
 * counts prop for its own batch and hands the completions to the composer.
 *
 * @param props - Study, batch, thread posts, counts, author photos and composer state.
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
  onComposerOpenChange
}: Readonly<BatchRowProps>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const state = stateOf(batch, today);
  const ordered = useMemo(
    () => posts.toSorted((a, b) => Date.parse(a.time) - Date.parse(b.time)),
    [posts]
  );

  return (
    <li
      data-testid='batch-row'
      data-batch-id={batch.id}
      data-state={state}
      className={ROW_CLASS}
    >
      <BatchHeaderGroup
        batch={batch}
        index={index}
        state={state}
        locale={locale}
      />
      <BatchMetaLine
        state={state}
        batch={batch}
        today={today}
        counts={counts}
        locale={locale}
      />
      <QuestionnaireChips batch={batch} />
      {ordered.length === 0 ? (
        <p className={META_CLASS}>{t('manage.thread_empty')}</p>
      ) : (
        <ol data-testid='batch-thread' className='flex flex-col'>
          {ordered.map(post => (
            <BatchPost
              key={post.id ?? `${post.time}-${post.text}`}
              post={post}
              photoUrl={
                post.authorName ? authorPhotos?.[post.authorName] : undefined
              }
              locale={locale}
            />
          ))}
        </ol>
      )}
      <BatchFindingComposer
        study={study}
        batch={batch}
        open={composerOpen}
        onOpenChange={onComposerOpenChange}
        completions={counts?.completions ?? 0}
      />
    </li>
  );
}
