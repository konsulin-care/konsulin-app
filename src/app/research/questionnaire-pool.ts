/**
 * Questionnaire pool helpers for the study wizard.
 *
 * The study has one unique pool of questionnaire ids. Adding an id appends it
 * to every unlocked batch, removing an id drops it from every unlocked batch,
 * and locked batches plus other per-batch choices stay untouched.
 */

interface BatchWithQuestionnaires {
  questionnaireIds: string[];
}

interface PoolChange {
  batches: string[][];
  previous: string[];
  next: string[];
  lockedIndices: number[];
}

/**
 * Deduplicate ids while keeping the first-seen order.
 *
 * @param ids - Ids possibly containing duplicates
 * @returns Unique ids in first-seen order
 */
export function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

/**
 * Flatten all batch questionnaire ids into the study's unique pool.
 *
 * @param batches - Batches holding their own questionnaire id lists
 * @returns Each id once, in first-seen order across batches
 */
export function poolFromBatches(batches: BatchWithQuestionnaires[]): string[] {
  return uniqueIds(batches.flatMap(batch => batch.questionnaireIds));
}

/**
 * Apply a pool change to the per-batch questionnaire id lists.
 *
 * Newly added ids are appended to every unlocked batch that lacks them, and
 * dropped ids are removed from every unlocked batch. Locked batches are
 * returned as copies of their original lists.
 *
 * @param args - Current batch id lists, previous and next pools, locked batch indices
 * @returns New per-batch id lists reflecting the pool change
 */
export function applyPoolChange(args: PoolChange): string[][] {
  const { batches, previous, next, lockedIndices } = args;
  const previousSet = new Set(previous);
  const nextSet = new Set(next);
  const locked = new Set(lockedIndices);
  const added = next.filter(id => !previousSet.has(id));
  const removed = new Set(previous.filter(id => !nextSet.has(id)));

  return batches.map((ids, index) => {
    if (locked.has(index)) {
      return [...ids];
    }

    const kept = ids.filter(id => !removed.has(id));
    const present = new Set(kept);
    const appended: string[] = [];
    for (const id of added) {
      if (!present.has(id)) {
        present.add(id);
        appended.push(id);
      }
    }

    return [...kept, ...appended];
  });
}
