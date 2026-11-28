import type { Annotation, Extension, ResearchStudy } from 'fhir/r4';
import { FhirExtensionUrls } from './extensions';

/** Input for a new finding. */
export interface NewFinding {
  text: string;
  time: string;
  authorReference: string;
  authorDisplay?: string;
  participantCount?: number;
  batchId?: string;
}

/** A finding read back from a study note. */
export interface StudyFinding {
  text: string;
  time: string;
  authorName?: string;
  participantCount?: number;
  batchId?: string;
  edited: boolean;
}

const BATCH_PREFIX = 'PlanDefinition/';

/**
 * Read the batch id from a finding note's findingBatch extension.
 *
 * @param note - The annotation to inspect
 * @returns The batch id without the `PlanDefinition/` prefix, or undefined
 */
function readBatchId(note: Annotation): string | undefined {
  const reference = note.extension?.find(
    e => e.url === FhirExtensionUrls.findingBatch
  )?.valueReference?.reference;
  if (!reference) return undefined;
  return reference.startsWith(BATCH_PREFIX)
    ? reference.slice(BATCH_PREFIX.length)
    : reference;
}

/**
 * Build the extensions for a finding note.
 *
 * @param finding - The finding input
 * @param edited - Whether the finding replaces an earlier one
 * @returns The note extension array, or undefined when empty
 */
function buildExtensions(
  finding: NewFinding,
  edited: boolean
): Extension[] | undefined {
  const extensions: Extension[] = [];
  if (finding.participantCount !== undefined) {
    extensions.push({
      url: FhirExtensionUrls.findingParticipantCount,
      valueInteger: finding.participantCount
    });
  }
  if (finding.batchId) {
    extensions.push({
      url: FhirExtensionUrls.findingBatch,
      valueReference: { reference: `${BATCH_PREFIX}${finding.batchId}` }
    });
  }
  if (edited) {
    extensions.push({
      url: FhirExtensionUrls.findingEdited,
      valueBoolean: true
    });
  }
  return extensions.length > 0 ? extensions : undefined;
}

/**
 * Build a finding annotation from a NewFinding.
 *
 * @param finding - The finding input
 * @param edited - Whether the finding replaces an earlier one
 * @returns The annotation to store in the study notes
 */
function buildNote(finding: NewFinding, edited: boolean): Annotation {
  const note: Annotation = {
    text: finding.text,
    time: finding.time,
    authorReference: {
      reference: finding.authorReference,
      display: finding.authorDisplay
    }
  };
  const extensions = buildExtensions(finding, edited);
  if (extensions) note.extension = extensions;
  return note;
}

/**
 * Append a finding note to a study, keeping existing notes.
 *
 * @param study - The ResearchStudy
 * @param finding - Finding text, time, author and participant count
 * @returns A new ResearchStudy with the note added
 */
export function appendFinding(
  study: ResearchStudy,
  finding: NewFinding
): ResearchStudy {
  return {
    ...study,
    note: [...(study.note ?? []), buildNote(finding, false)]
  };
}

/**
 * Insert or replace a finding for its batch, keeping all other notes.
 *
 * When a note already maps to the same batch id, that note is replaced in
 * place, its time becomes the edit time, and the findingEdited extension is
 * set. Otherwise the finding is appended. The input study is not mutated.
 *
 * @param study - The ResearchStudy
 * @param finding - Finding text, time, author, participant count and batch
 * @returns A new ResearchStudy with the finding upserted
 */
export function upsertFinding(
  study: ResearchStudy,
  finding: NewFinding
): ResearchStudy {
  const notes = study.note ?? [];
  if (!finding.batchId) {
    return {
      ...study,
      note: [...notes, buildNote(finding, false)]
    };
  }
  const index = notes.findIndex(n => readBatchId(n) === finding.batchId);
  if (index === -1) {
    return {
      ...study,
      note: [...notes, buildNote(finding, false)]
    };
  }
  const nextNotes = notes.map((note, i) =>
    i === index ? buildNote(finding, true) : note
  );
  return { ...study, note: nextNotes };
}

/**
 * Read findings from a study, newest first.
 *
 * @param study - The ResearchStudy
 * @returns Findings sorted by time descending
 */
export function readFindings(study: ResearchStudy): StudyFinding[] {
  const notes = study.note ?? [];
  return notes
    .map(n => ({
      text: n.text,
      time: n.time ?? '',
      authorName: n.authorReference?.display,
      participantCount: n.extension?.find(
        e => e.url === FhirExtensionUrls.findingParticipantCount
      )?.valueInteger,
      batchId: readBatchId(n),
      edited:
        n.extension?.find(e => e.url === FhirExtensionUrls.findingEdited)
          ?.valueBoolean === true
    }))
    .toSorted((a, b) => Date.parse(b.time) - Date.parse(a.time));
}
