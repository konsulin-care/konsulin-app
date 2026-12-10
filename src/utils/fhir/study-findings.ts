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

/**
 * A finding on a study note.
 *
 * `id` is optional here so callers that only hold finding data (for example
 * a composer prefill fixture) need not invent one. Findings read from a study
 * always carry it, see {@link ReadStudyFinding}.
 */
export interface StudyFinding {
  /** Stable note id used to edit this finding later. */
  id?: string;
  text: string;
  time: string;
  authorName?: string;
  participantCount?: number;
  batchId?: string;
  edited: boolean;
}

/** A finding read back from a study, always carrying its stable note id. */
export interface ReadStudyFinding extends StudyFinding {
  id: string;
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
 * Derive a stable id for a note, falling back to its position when the
 * stored annotation predates note ids.
 *
 * @param note - The annotation to identify
 * @param index - Position of the note in the study
 * @returns The note id
 */
function noteIdOf(note: Annotation, index: number): string {
  return note.id ?? `note-${index}`;
}

/**
 * Build a unique id for a finding that is appended to a study.
 *
 * @param finding - The finding input
 * @param notes - Existing notes the new id must not collide with
 * @returns A stable, unique note id
 */
function makeNoteId(finding: NewFinding, notes: readonly Annotation[]): string {
  const batch = finding.batchId ?? 'general';
  const base = `finding-${batch}-${finding.time}`;
  let candidate = base;
  let suffix = 1;
  while (notes.some(note => note.id === candidate)) {
    candidate = `${base}-${suffix}`;
    suffix += 1;
  }
  return candidate;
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
 * @param id - Stable note id to store on the annotation
 * @returns The annotation to store in the study notes
 */
function buildNote(
  finding: NewFinding,
  edited: boolean,
  id: string
): Annotation {
  const note: Annotation = {
    id,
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
 * Append a finding to a study, keeping every existing note.
 *
 * Several findings may map to the same batch; each gets its own stable id
 * so a later update can replace exactly that note. The input is not mutated.
 *
 * @param study - The ResearchStudy
 * @param finding - Finding text, time, author, participant count and batch
 * @returns A new ResearchStudy with the finding appended
 */
export function appendFinding(
  study: ResearchStudy,
  finding: NewFinding
): ResearchStudy {
  const notes = study.note ?? [];
  const note = buildNote(finding, false, makeNoteId(finding, notes));
  return { ...study, note: [...notes, note] };
}

/**
 * Replace the finding note matched by id and mark it edited.
 *
 * The replacement keeps the matched note's position and id, sets its time
 * to the edit time and adds the findingEdited extension. When the id does
 * not match a note the finding is appended instead. The input is not
 * mutated.
 *
 * @param study - The ResearchStudy
 * @param finding - Finding text, time, author, participant count and batch
 * @param noteId - Stable id of the note to replace
 * @returns A new ResearchStudy with the finding replaced
 */
export function updateFinding(
  study: ResearchStudy,
  finding: NewFinding,
  noteId: string
): ResearchStudy {
  const notes = study.note ?? [];
  const index = notes.findIndex((note, i) => noteIdOf(note, i) === noteId);
  if (index === -1) return appendFinding(study, finding);
  const id = notes[index].id ?? noteId;
  const nextNotes = notes.map((note, i) =>
    i === index ? buildNote(finding, true, id) : note
  );
  return { ...study, note: nextNotes };
}

/**
 * Read findings from a study, newest first.
 *
 * @param study - The ResearchStudy
 * @returns Findings sorted by time descending, each with its stable note id
 */
export function readFindings(study: ResearchStudy): ReadStudyFinding[] {
  const notes = study.note ?? [];
  return notes
    .map((note, index) => ({
      id: noteIdOf(note, index),
      text: note.text,
      time: note.time ?? '',
      authorName: note.authorReference?.display,
      participantCount: note.extension?.find(
        e => e.url === FhirExtensionUrls.findingParticipantCount
      )?.valueInteger,
      batchId: readBatchId(note),
      edited:
        note.extension?.find(e => e.url === FhirExtensionUrls.findingEdited)
          ?.valueBoolean === true
    }))
    .toSorted((a, b) => Date.parse(b.time) - Date.parse(a.time));
}
