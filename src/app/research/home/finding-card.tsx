'use client';

import FindingPost from '@/components/research/finding-post';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import type { FindingsFeedItem } from '@/utils/fhir/findings-feed';
import { formatRelativeTime } from '@/utils/format-relative-time';
import Link from 'next/link';

const CARD_CLASS =
  'border-border bg-card flex flex-col gap-3 rounded-lg border p-4';
const META_CLASS = 'text-muted-foreground text-xs';
const META_SEPARATOR = ' · ';
const CHIP_CLASS =
  'inline-flex w-fit items-center rounded-full px-2.5 py-0.5 text-xs font-medium';
const JOIN_LINK_CLASS =
  'text-foreground text-sm font-medium underline underline-offset-4';

/** Props of one participant finding card. */
export interface FindingCardProps {
  /** Feed item rendered as a post card. */
  item: FindingsFeedItem;
}

/**
 * Study route for a feed item, used by the title and the join-to-read link.
 *
 * @param studyId - Id of the study the finding belongs to.
 * @returns The study page href with the id query parameter.
 */
function studyHref(studyId: string): string {
  return `/study?id=${encodeURIComponent(studyId)}`;
}

/**
 * Post head of the card: the study title as a link, the sponsor kicker, the
 * batch index with the relative posted time, and a chip telling the reader
 * whether they have joined the study.
 *
 * @param props - Feed item supplying study identity and lock state.
 * @returns The head element.
 */
function CardHeader({ item }: Readonly<{ item: FindingsFeedItem }>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const locked = item.locked === true;
  const group = item.groupName ?? t('side_facts.run_by_fallback');

  return (
    <header className='flex flex-col gap-1'>
      <div className='flex items-start justify-between gap-2'>
        <h3 className='text-foreground text-card-title'>
          <Link
            data-testid='finding-card-title'
            href={studyHref(item.studyId)}
            className='underline-offset-4 hover:underline'
          >
            {item.studyTitle}
          </Link>
        </h3>
        <span
          data-testid='finding-card-chip'
          data-state={locked ? 'locked' : 'joined'}
          className={`${CHIP_CLASS} ${
            locked ? 'bg-muted text-charcoal-700' : 'bg-accent text-foreground'
          }`}
        >
          {locked ? t('locked') : t('overview.shared')}
        </span>
      </div>
      <p data-testid='finding-card-sponsor' className={META_CLASS}>
        {group}
      </p>
      <p data-testid='finding-card-meta' className={META_CLASS}>
        {item.batchIndex === undefined ? null : (
          <>
            <span data-testid='finding-card-batch'>
              {t('findings.batch_label', { index: item.batchIndex })}
            </span>
            {META_SEPARATOR}
          </>
        )}
        <span data-testid='finding-card-time'>
          {formatRelativeTime(item.time, locale)}
        </span>
      </p>
    </header>
  );
}

/**
 * Footer of the post: the participant count the finding is based on. The
 * count is omitted when the feed hides it below the floor.
 *
 * @param props - Feed item supplying the count.
 * @returns The footer element, or null when the count is hidden.
 */
function CardFooter({ item }: Readonly<{ item: FindingsFeedItem }>) {
  const t = useTranslations('research');
  const count = item.participantCount;
  if (count === undefined) return null;
  const participants = t(
    count === 1
      ? 'joined_card.participants_one'
      : 'joined_card.participants_other',
    { count }
  );

  return (
    <p data-testid='finding-card-footer' className={META_CLASS}>
      {participants}
    </p>
  );
}

/**
 * Locked body: a blurred placeholder that never carries the finding text,
 * plus the link that explains what unlocks it. The header and footer stay
 * sharp so the reader still sees the study, batch and participant count.
 *
 * @param props - Feed item supplying the study id.
 * @returns The locked body element.
 */
function LockedBody({ item }: Readonly<{ item: FindingsFeedItem }>) {
  const t = useTranslations('research');

  return (
    <div className='flex flex-col gap-2'>
      <div
        data-testid='finding-card-locked-body'
        aria-hidden='true'
        className='flex flex-col gap-1 blur-sm select-none'
      >
        <Skeleton className='h-4 w-4/5 rounded' />
        <Skeleton className='h-4 w-3/5 rounded' />
      </div>
      <Link
        data-testid='finding-card-join'
        href={studyHref(item.studyId)}
        className={JOIN_LINK_CLASS}
      >
        {t('findings.join_to_read')}
      </Link>
    </div>
  );
}

/**
 * Participant finding card built on the shared post grammar: study identity
 * and the relative posted time in the head, the markdown body as a post, and
 * the participant count in the footer. A locked finding blurs only the body.
 *
 * @param props - Feed item to render.
 * @returns The finding card element.
 */
export default function FindingCard({ item }: Readonly<FindingCardProps>) {
  const locked = item.locked === true;

  return (
    <article
      data-testid='finding-card'
      data-locked={locked ? 'true' : 'false'}
      className={CARD_CLASS}
    >
      {locked ? (
        <>
          <CardHeader item={item} />
          <LockedBody item={item} />
          <CardFooter item={item} />
        </>
      ) : (
        <FindingPost
          body={item.text}
          head={<CardHeader item={item} />}
          footer={
            item.participantCount === undefined ? undefined : (
              <CardFooter item={item} />
            )
          }
        />
      )}
    </article>
  );
}
