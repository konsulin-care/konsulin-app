'use client';

import FindingPost from '@/components/research/finding-post';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslations } from '@/i18n';
import { useLocale } from '@/lib/locale';
import type { FindingsFeedItem } from '@/utils/fhir/findings-feed';
import { formatBatchDate } from '@/utils/format-batch-date';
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
 * Card header: the study title as a link, the sponsor kicker, the batch index
 * and a chip telling the reader whether they have joined the study.
 *
 * @param props - Feed item supplying study identity and lock state.
 * @returns The card header element.
 */
function CardHeader({ item }: Readonly<{ item: FindingsFeedItem }>) {
  const t = useTranslations('research');
  const locked = item.locked === true;
  const group = item.groupName ?? t('side_facts.run_by_fallback');

  return (
    <header className='flex flex-col gap-1'>
      <div className='flex items-start justify-between gap-2'>
        <h3 className='text-foreground text-base font-bold'>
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
      {item.batchIndex === undefined ? null : (
        <span data-testid='finding-card-batch' className={META_CLASS}>
          {t('findings.batch_label', { index: item.batchIndex })}
        </span>
      )}
    </header>
  );
}

/**
 * Card footer: the participant count the finding is based on plus its posted
 * date. The count is omitted when the feed hides it below the floor.
 *
 * @param props - Feed item supplying the count and time.
 * @returns The footer element.
 */
function CardFooter({ item }: Readonly<{ item: FindingsFeedItem }>) {
  const t = useTranslations('research');
  const locale = useLocale();
  const posted = t('manage.posted_on', {
    date: formatBatchDate(item.time, locale)
  });
  const count = item.participantCount;
  if (count === undefined) {
    return (
      <p data-testid='finding-card-footer' className={META_CLASS}>
        {posted}
      </p>
    );
  }
  const participants = t(
    count === 1
      ? 'joined_card.participants_one'
      : 'joined_card.participants_other',
    { count }
  );

  return (
    <p data-testid='finding-card-footer' className={META_CLASS}>
      {participants}
      {META_SEPARATOR}
      {posted}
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
 * Participant finding card built on the shared post grammar: study identity in
 * the header, the markdown body as a post, and the participant count with the
 * posted date in the footer. A locked finding blurs only the body.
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
      <CardHeader item={item} />
      {locked ? (
        <>
          <LockedBody item={item} />
          <CardFooter item={item} />
        </>
      ) : (
        <FindingPost body={item.text} footer={<CardFooter item={item} />} />
      )}
    </article>
  );
}
