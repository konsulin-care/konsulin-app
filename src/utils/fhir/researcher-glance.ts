import { differenceInCalendarDays, parseISO } from 'date-fns';
import type { ResearchStudy } from 'fhir/r4';
import type { ResearchBatch } from './research';
import { owesFinding } from './researcher-study-status';
import { readFindings } from './study-findings';

/** A study with its batches, as shown on the researcher surfaces. */
export interface GlanceStudy {
  study: ResearchStudy;
  batches: readonly ResearchBatch[];
}

/** The open batch closing soonest, with the days left to close it. */
export interface ClosingNextOpen {
  closesOn: string;
  daysLeft: number;
  studyId: string;
  title: string;
}

/** The upcoming batch opening soonest, when no batch is open. */
export interface ClosingNextUpcoming {
  opensOn: string;
  studyId: string;
  title: string;
  /** One-based index of the batch inside its study. */
  batchIndex: number;
}

/** What the at-a-glance "Closing next" tile shows, or null when idle. */
export type ClosingNext = ClosingNextOpen | ClosingNextUpcoming;

/** Closed batches that still owe a finding. */
export interface FindingsToWrite {
  count: number;
  /** Oldest closed batch owing a finding, when any. */
  oldest?: {
    studyId: string;
    title: string;
    batchIndex: number;
    closedOn: string;
  };
}

/**
 * Counts the batches that span the reference date across all studies.
 *
 * @param studies - Studies with their batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Number of open batches.
 */
export function openBatchCount(
  studies: readonly GlanceStudy[],
  today: string
): number {
  return studies.reduce(
    (total, entry) =>
      total +
      entry.batches.filter(b => b.start <= today && today <= b.end).length,
    0
  );
}

/**
 * Whole calendar days from the reference date until a batch closes.
 *
 * @param end - Batch close date, yyyy-mm-dd.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns Days remaining; 0 when the batch closes today or earlier.
 */
function daysLeftOf(end: string, today: string): number {
  return Math.max(0, differenceInCalendarDays(parseISO(end), parseISO(today)));
}

/** One batch paired with the study entry it belongs to. */
interface BatchEntry {
  batch: ResearchBatch;
  entry: GlanceStudy;
}

/**
 * Pairs every batch matching a predicate with its study entry.
 *
 * @param studies - Studies with their batches.
 * @param matches - Batch predicate.
 * @returns One entry per matching batch.
 */
function matchingBatches(
  studies: readonly GlanceStudy[],
  matches: (batch: ResearchBatch) => boolean
): BatchEntry[] {
  return studies.flatMap(entry =>
    entry.batches.filter(b => matches(b)).map(batch => ({ batch, entry }))
  );
}

/**
 * Finds the open batch closing soonest, else the upcoming batch opening
 * soonest, else null.
 *
 * @param studies - Studies with their batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The closing or opening batch, or null when no batch is ahead.
 */
export function closingNext(
  studies: readonly GlanceStudy[],
  today: string
): ClosingNext | null {
  const open = matchingBatches(
    studies,
    b => b.start <= today && today <= b.end
  ).toSorted((a, b) => a.batch.end.localeCompare(b.batch.end))[0];

  if (open) {
    return {
      closesOn: open.batch.end,
      daysLeft: daysLeftOf(open.batch.end, today),
      studyId: open.entry.study.id ?? '',
      title: open.entry.study.title ?? ''
    };
  }

  const upcoming = matchingBatches(studies, b => b.start > today).toSorted(
    (a, b) => a.batch.start.localeCompare(b.batch.start)
  )[0];
  if (!upcoming) return null;
  const batchIndex = upcoming.entry.batches.findIndex(
    batch => batch.id === upcoming.batch.id
  );
  return {
    opensOn: upcoming.batch.start,
    studyId: upcoming.entry.study.id ?? '',
    title: upcoming.entry.study.title ?? '',
    batchIndex: batchIndex + 1
  };
}

/**
 * Counts the closed batches that still owe a finding across all studies and
 * reports the oldest of them.
 *
 * @param studies - Studies with their batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The count and, when any, the oldest owed batch.
 */
export function findingsToWrite(
  studies: readonly GlanceStudy[],
  today: string
): FindingsToWrite {
  const owed: NonNullable<FindingsToWrite['oldest']>[] = [];

  for (const entry of studies) {
    const findings = readFindings(entry.study);
    entry.batches.forEach((batch, index) => {
      if (!owesFinding(batch, findings, today)) return;
      owed.push({
        studyId: entry.study.id ?? '',
        title: entry.study.title ?? '',
        batchIndex: index + 1,
        closedOn: batch.end
      });
    });
  }

  const oldest = owed.toSorted((a, b) =>
    a.closedOn.localeCompare(b.closedOn)
  )[0];
  return oldest ? { count: owed.length, oldest } : { count: 0 };
}
