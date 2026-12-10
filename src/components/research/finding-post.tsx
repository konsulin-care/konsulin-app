'use client';

import type { ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';

/**
 * Props for the shared finding post grammar used by the manage thread and the
 * participant card.
 */
export interface FindingPostProps {
  /** Post text rendered as markdown. */
  body: string;
  /** Identity column rendered left of the content, e.g. an avatar. */
  gutter?: ReactNode;
  /** Header line above the body, e.g. author name and post time. */
  head?: ReactNode;
  /** Footer line below the body, e.g. batch or audience meta. */
  footer?: ReactNode;
  /** Whether another post follows this one in the thread. */
  hasNext?: boolean;
}

/**
 * Renders one finding post: a gutter slot, a head slot, the markdown body and
 * a footer line. When another post follows, a hairline connector runs down
 * the gutter to visually link the thread.
 *
 * @param props - Body markdown plus optional gutter, head, footer and thread flag.
 * @returns The post article element.
 */
export default function FindingPost({
  body,
  gutter,
  head,
  footer,
  hasNext = false
}: Readonly<FindingPostProps>) {
  return (
    <article data-testid='finding-post' className='flex gap-3'>
      <div className='flex w-10 shrink-0 flex-col items-center'>
        <div
          data-testid='finding-post-gutter'
          className='bg-muted flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full'
        >
          {gutter}
        </div>
        {hasNext ? (
          <div
            data-testid='finding-post-connector'
            aria-hidden='true'
            className='bg-border mt-2 w-px grow'
          />
        ) : null}
      </div>
      <div className='min-w-0 grow pb-4'>
        {head ? (
          <div
            data-testid='finding-post-head'
            className='mb-1 flex flex-wrap items-center gap-2'
          >
            {head}
          </div>
        ) : null}
        <div
          data-testid='finding-post-body'
          className='text-charcoal-700 text-sm leading-relaxed'
        >
          <ReactMarkdown>{body}</ReactMarkdown>
        </div>
        {footer ? (
          <div
            data-testid='finding-post-footer'
            className='text-muted-foreground mt-2 text-xs'
          >
            {footer}
          </div>
        ) : null}
      </div>
    </article>
  );
}
