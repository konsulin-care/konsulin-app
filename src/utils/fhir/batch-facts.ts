import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { ResearchBatch } from './research';

/** State of a batch relative to a reference date. */
export type BatchState = 'closed' | 'open' | 'upcoming';

/** Minimal batch projection needed to classify its window. */
export type BatchWindow = Pick<ResearchBatch, 'start' | 'end'>;

/**
 * Classifies a batch window against a reference date.
 *
 * A batch is closed once its inclusive end is before the reference date, open
 * while the reference date falls inside the window, and upcoming when it
 * starts after the reference date.
 *
 * @param batch - The batch window to classify.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Closed, open, or upcoming.
 */
export function batchState(batch: BatchWindow, today: string): BatchState {
  if (batch.end < today) return 'closed';
  if (batch.start <= today) return 'open';
  return 'upcoming';
}

/**
 * Counts whole calendar days from one date to a later date.
 *
 * String comparison is chronological for yyyy-mm-dd input, and a target on or
 * before the reference date yields zero.
 *
 * @param from - Reference date, yyyy-mm-dd.
 * @param to - Target date, yyyy-mm-dd.
 * @returns Whole days until the target, never negative.
 */
export function daysUntil(from: string, to: string): number {
  return Math.max(0, differenceInCalendarDays(parseISO(to), parseISO(from)));
}

/**
 * Computes the finished-over-responses completion rate as a percentage.
 *
 * @param finished - Number of responses that finished the batch.
 * @param responses - Number of responses received.
 * @returns The rounded percentage, or null when there are no responses.
 */
export function completionRate(
  finished: number,
  responses: number
): number | null {
  if (responses <= 0) return null;
  return Math.round((finished / responses) * 100);
}
