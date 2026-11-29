import type { ResearchStudy } from 'fhir/r4';
import type { ResearchBatch } from './research';
import { readFindings, type StudyFinding } from './study-findings';

/** The status of one researcher study, as shown on the study card chip. */
export type ResearcherStudyStatus =
  | { kind: 'finding-due'; batchIndex: number }
  | { kind: 'open'; closesOn: string }
  | { kind: 'upcoming'; opensOn: string }
  | { kind: 'finished' };

/**
 * Whether a batch still owes a finding.
 *
 * A batch owes a finding when it is closed (its end is before today), no
 * finding is mapped to it, and no legacy unmapped finding is dated after its
 * end.
 *
 * @param batch - The batch to check.
 * @param findings - Findings read from the study notes.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns True when the batch is closed and still needs a finding.
 */
export function owesFinding(
  batch: ResearchBatch,
  findings: readonly StudyFinding[],
  today: string
): boolean {
  if (batch.end >= today) return false;
  return !findings.some(
    f =>
      f.batchId === batch.id ||
      (f.batchId === undefined && f.time.slice(0, 10) > batch.end)
  );
}

/**
 * Derives the status of one researcher study; first match wins.
 *
 * A closed batch owing a finding makes the study `finding-due`. Otherwise an
 * ongoing batch wins, then a future batch, then `finished`.
 *
 * @param study - The ResearchStudy, whose notes hold the posted findings.
 * @param batches - The study batches.
 * @param today - Reference date, yyyy-mm-dd.
 * @returns The study status.
 */
export function researcherStudyStatus(
  study: ResearchStudy,
  batches: readonly ResearchBatch[],
  today: string
): ResearcherStudyStatus {
  const findings = readFindings(study);
  const batchIndex = batches.findIndex(b => owesFinding(b, findings, today));
  if (batchIndex !== -1) return { kind: 'finding-due', batchIndex };

  const open = batches
    .filter(b => b.start <= today && today <= b.end)
    .toSorted((a, b) => a.end.localeCompare(b.end))[0];
  if (open) return { kind: 'open', closesOn: open.end };

  const next = batches
    .filter(b => b.start > today)
    .toSorted((a, b) => a.start.localeCompare(b.start))[0];
  if (next) return { kind: 'upcoming', opensOn: next.start };

  return { kind: 'finished' };
}
