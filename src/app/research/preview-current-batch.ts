/** A dated period, as stored for a research batch. */
export interface DatedPeriod {
  /** Window start, yyyy-mm-dd. */
  start: string;
  /** Window end (inclusive), yyyy-mm-dd. */
  end: string;
}

/** A batch picked from a list, together with its position. */
export interface CurrentBatchPick<T> {
  batch: T;
  /** Zero-based index of the picked batch in the input list. */
  index: number;
}

/**
 * Picks the batch a participant is answering right now.
 *
 * Prefers the batch open today (start <= today <= end), falls back to the
 * earliest upcoming batch (start > today), then to the first batch.
 *
 * @param batches - candidate batches in stored order
 * @param today - today's local date as yyyy-mm-dd
 * @returns the picked batch and its index, or undefined for no batches
 */
export function pickCurrentBatch<T extends DatedPeriod>(
  batches: T[],
  today: string
): CurrentBatchPick<T> | undefined {
  if (batches.length === 0) return undefined;

  const openIndex = batches.findIndex(
    batch => batch.start <= today && today <= batch.end
  );
  if (openIndex !== -1) return { batch: batches[openIndex], index: openIndex };

  let upcomingIndex = -1;
  for (let index = 0; index < batches.length; index += 1) {
    const candidate = batches[index];
    if (candidate.start <= today) continue;
    if (upcomingIndex < 0 || candidate.start < batches[upcomingIndex].start) {
      upcomingIndex = index;
    }
  }
  if (upcomingIndex >= 0) {
    return { batch: batches[upcomingIndex], index: upcomingIndex };
  }

  return { batch: batches[0], index: 0 };
}
