import type { ResearchStudy } from 'fhir/r4';
import type { ResearchBatch } from './research';
import { readFindings } from './study-findings';

/** Batch line shown on a researcher study card. */
export type StudyBatchLine =
  | { kind: 'open'; index: number; total: number; date: string }
  | { kind: 'upcoming'; index: number; total: number; date: string }
  | { kind: 'closed'; total: number }
  | { kind: 'none' };

/** Summary of one researcher study card. */
export interface StudyCardSummary {
  /** The current batch line, or none when the study has no batches. */
  batchLine: StudyBatchLine;
  /** Ids of batches that have a mapped finding, in batch order. */
  findingBatchIds: string[];
  /** Number of batches that have a mapped finding. */
  findingsPosted: number;
  /** Total number of batches. */
  findingsTotal: number;
  /** The open batch with its 1-based index, or null when none is open. */
  focusBatch: { batch: ResearchBatch; index: number } | null;
}

/** Returns the open batch closing earliest, or undefined when none is open. */
function openBatchOf(
  batches: readonly ResearchBatch[],
  today: string
): ResearchBatch | undefined {
  return batches
    .filter(b => b.start <= today && today <= b.end)
    .toSorted((a, b) => a.end.localeCompare(b.end))[0];
}

/**
 * Derives the batch line for a study card.
 *
 * Prefers the batch spanning today (earliest closing when several), then the
 * earliest future batch, then a closed line when batches exist, then none.
 * Indices are 1-based in the given batch order.
 *
 * @param batches - The study batches in display order.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The batch line for the card.
 */
function batchLineOf(
  batches: readonly ResearchBatch[],
  today: string
): StudyBatchLine {
  const open = openBatchOf(batches, today);
  if (open) {
    const index = batches.findIndex(b => b.id === open.id);
    return {
      kind: 'open',
      index: index + 1,
      total: batches.length,
      date: open.end
    };
  }

  const upcoming = batches.findIndex(b => b.start > today);
  if (upcoming !== -1) {
    const earliest = batches
      .filter(b => b.start > today)
      .toSorted((a, b) => a.start.localeCompare(b.start))[0];
    const index = batches.findIndex(b => b.id === earliest.id);
    return {
      kind: 'upcoming',
      index: index + 1,
      total: batches.length,
      date: earliest.start
    };
  }

  if (batches.length > 0) return { kind: 'closed', total: batches.length };
  return { kind: 'none' };
}

/**
 * Summarizes a study for its researcher card.
 *
 * @param study - The ResearchStudy, whose notes hold the posted findings.
 * @param batches - The study batches in display order.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The card summary.
 */
export function summarizeStudyCard(
  study: ResearchStudy,
  batches: readonly ResearchBatch[],
  today: string
): StudyCardSummary {
  const findings = readFindings(study);
  const findingBatchIds = batches
    .filter(b => findings.some(f => f.batchId === b.id))
    .map(b => b.id);

  const batchLine = batchLineOf(batches, today);
  const open =
    batchLine.kind === 'open' ? openBatchOf(batches, today) : undefined;
  const focusIndex = open ? batches.findIndex(b => b.id === open.id) : -1;
  const focusBatch =
    focusIndex === -1
      ? null
      : { batch: batches[focusIndex], index: focusIndex + 1 };

  return {
    batchLine,
    findingBatchIds,
    findingsPosted: findingBatchIds.length,
    findingsTotal: batches.length,
    focusBatch
  };
}
