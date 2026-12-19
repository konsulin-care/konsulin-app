'use client';

import { useTranslations } from '@/i18n';
import { cn } from '@/lib/utils';
import type { ResearchBatch } from '@/utils/fhir/research';

/** State of one batch relative to the reference date. */
type BatchState = 'closed' | 'open' | 'upcoming';

const STATE_KEY: Record<BatchState, string> = {
  closed: 'manage.batch_closed',
  open: 'manage.batch_open',
  upcoming: 'manage.batch_upcoming'
};

/** Props of the batch index rail. */
export interface BatchIndexRailProps {
  /** Batches of the study, in batch order. */
  batches: readonly ResearchBatch[];
  /** Reference date, yyyy-mm-dd. */
  today: string;
  /** Batch currently expanded in the feed, or null when all are collapsed. */
  openBatchId: string | null;
  /** Called when a rail entry asks to expand its batch. */
  onSelect: (batchId: string) => void;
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
 * Batch index of the feed: a sticky side rail from lg up and a horizontally
 * scrollable chip strip below it. Every entry carries the batch number and its
 * state, and the entry of the expanded batch is marked active.
 *
 * @param props - Batches, reference date, expanded batch and select handler.
 * @returns The index rail navigation element.
 */
export default function BatchIndexRail({
  batches,
  today,
  openBatchId,
  onSelect
}: Readonly<BatchIndexRailProps>) {
  const t = useTranslations('research');

  return (
    <nav
      data-testid='batch-index-rail'
      aria-label={t('manage.batches_heading')}
      className='order-first lg:sticky lg:top-20 lg:order-none lg:self-start'
    >
      <ol className='flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible'>
        {batches.map((batch, index) => {
          const state = stateOf(batch, today);
          const active = batch.id === openBatchId;
          return (
            <li key={batch.id} className='shrink-0 lg:shrink'>
              <button
                type='button'
                data-testid='batch-index-entry'
                data-batch-id={batch.id}
                data-state={state}
                data-active={active ? 'true' : 'false'}
                aria-current={active ? 'true' : undefined}
                onClick={() => onSelect(batch.id)}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left',
                  active
                    ? 'border-primary bg-muted'
                    : 'border-border bg-card hover:bg-muted'
                )}
              >
                <span className='text-foreground text-sm font-medium'>
                  {t('batch_number', { index: index + 1 })}
                </span>
                <span className='text-muted-foreground text-xs'>
                  {t(STATE_KEY[state])}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
