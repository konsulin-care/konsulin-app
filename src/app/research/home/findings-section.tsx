'use client';

import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import type { FindingsFeedItem } from '@/utils/fhir/findings-feed';
import { useState } from 'react';
import FindingCard from './finding-card';

/** Number of finding threads shown before the show-more button. */
const VISIBLE_LIMIT = 3;

/** Props of the participant home findings section. */
export interface FindingsSectionProps {
  /** Feed built by buildFindingsFeed, in display order. */
  items: readonly FindingsFeedItem[];
  /** True while the underlying research data is loading. */
  isLoading?: boolean;
  /** True when the underlying research data failed to load. */
  isError?: boolean;
}

/** One thread of findings: its newest post plus the older posts behind it. */
interface FindingThread {
  /** Stable key for the thread. */
  key: string;
  /** Newest post, rendered as the thread card. */
  latest: FindingsFeedItem;
  /** Older posts, newest first, revealed by the disclosure. */
  earlier: FindingsFeedItem[];
  /** True when the thread belongs to a study the viewer has not joined. */
  locked: boolean;
}

/**
 * Comparator ordering findings newest first.
 *
 * @param a - First finding.
 * @param b - Second finding.
 * @returns Negative when a is newer than b.
 */
function newestFirst(a: FindingsFeedItem, b: FindingsFeedItem): number {
  return Date.parse(b.time) - Date.parse(a.time);
}

/**
 * Groups feed items into one thread per thread id, newest post first.
 *
 * @param items - Feed items in display order.
 * @returns Threads in the order their newest post appears in the feed.
 */
function groupThreads(items: readonly FindingsFeedItem[]): FindingThread[] {
  const groups = new Map<string, FindingsFeedItem[]>();

  for (const item of items) {
    const key = item.threadId ?? `${item.studyId}:${item.time}`;
    const posts = groups.get(key);
    if (posts) posts.push(item);
    else groups.set(key, [item]);
  }

  return [...groups].map(([key, posts]) => {
    const sorted = posts.toSorted(newestFirst);
    const latest = sorted[0];
    return {
      key,
      latest,
      earlier: sorted.slice(1),
      locked: latest.locked === true
    };
  });
}

/**
 * One thread card: the newest post in the finding card grammar, plus a
 * disclosure that reveals the older posts of the same thread.
 *
 * @param props - Thread to render.
 * @returns The thread list item.
 */
function ThreadCard({ thread }: Readonly<{ thread: FindingThread }>) {
  const [open, setOpen] = useState(false);
  const count = thread.earlier.length;

  return (
    <li data-testid='findings-thread'>
      <FindingCard item={thread.latest} />
      {count === 0 ? null : (
        <div className='pl-4'>
          <Button
            type='button'
            variant='link'
            data-testid='findings-earlier-toggle'
            aria-expanded={open}
            className='min-h-11'
            onClick={() => setOpen(value => !value)}
          >
            {open ? 'Hide earlier updates' : `Earlier updates (${count})`}
          </Button>
          {open ? (
            <div
              data-testid='findings-earlier-posts'
              className='flex flex-col gap-3'
            >
              {thread.earlier.map(post => (
                <FindingCard key={`${post.time}-${post.text}`} item={post} />
              ))}
            </div>
          ) : null}
        </div>
      )}
    </li>
  );
}

/**
 * One findings shelf: its threads in a list.
 *
 * @param props - Shelf test id and threads to render.
 * @returns The shelf list, or null when it has no threads.
 */
function Shelf({
  testId,
  threads
}: Readonly<{ testId: string; threads: readonly FindingThread[] }>) {
  if (threads.length === 0) return null;

  return (
    <ul data-testid={testId} className='flex flex-col gap-3'>
      {threads.map(thread => (
        <ThreadCard key={thread.key} thread={thread} />
      ))}
    </ul>
  );
}

/**
 * Skeleton shown while the research feed loads.
 *
 * @returns The loading placeholder.
 */
function FindingsLoading() {
  const t = useTranslations('research');
  return (
    <output
      data-testid='findings-loading'
      aria-busy='true'
      aria-label={t('loading_label')}
      className='flex flex-col gap-3'
    >
      <Skeleton className='h-16 w-full rounded-lg' />
      <Skeleton className='h-16 w-full rounded-lg' />
    </output>
  );
}

/**
 * Message shown when no findings are available yet.
 *
 * @returns The empty state paragraph.
 */
function FindingsEmpty() {
  const t = useTranslations('research');
  return (
    <p data-testid='findings-empty' className='text-charcoal-700 text-sm'>
      {t('findings.empty')}
    </p>
  );
}

/**
 * Participant home findings section: joined threads first, then threads the
 * viewer can unlock by joining. Each thread shows its newest post with an
 * earlier-updates disclosure, and Show more reveals the rest of the threads.
 * The heading comes from the page.
 *
 * @param props - Feed items and loading/error state.
 * @returns The section element.
 */
export default function FindingsSection({
  items,
  isLoading = false,
  isError = false
}: Readonly<FindingsSectionProps>) {
  const t = useTranslations('research');
  const tCommon = useTranslations('common');
  const [expanded, setExpanded] = useState(false);

  if (isLoading) return <FindingsLoading />;
  if (isError) {
    return (
      <p
        role='alert'
        data-testid='findings-error'
        className='text-charcoal-700 text-sm'
      >
        {tCommon('error.title')}
      </p>
    );
  }
  if (items.length === 0) return <FindingsEmpty />;

  const threads = groupThreads(items);
  const ordered = [
    ...threads.filter(thread => !thread.locked),
    ...threads.filter(thread => thread.locked)
  ];
  const visible = expanded ? ordered : ordered.slice(0, VISIBLE_LIMIT);
  const joined = visible.filter(thread => !thread.locked);
  const unlock = visible.filter(thread => thread.locked);
  const remaining = ordered.length - visible.length;

  return (
    <section
      data-testid='findings-section'
      aria-label={t('overview.get_back_findings')}
      className='flex flex-col gap-2'
    >
      <Shelf testId='findings-shelf-joined' threads={joined} />
      <Shelf testId='findings-shelf-locked' threads={unlock} />
      {remaining > 0 ? (
        <Button
          type='button'
          variant='link'
          data-testid='findings-show-more'
          className='min-h-11 self-start'
          onClick={() => setExpanded(true)}
        >
          {t('findings.show_more')}
        </Button>
      ) : null}
    </section>
  );
}
