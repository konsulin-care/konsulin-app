import type { ResearchStudy } from 'fhir/r4';
import type { ResearchBatch } from './research';
import { readFindings } from './study-findings';

/** One finding in the feed. */
export interface FindingsFeedItem {
  studyId: string;
  studyTitle: string;
  groupName?: string;
  text: string;
  time: string;
  participantCount?: number;
  /** 1-based index of the finding's batch within the study's batches. */
  batchIndex?: number;
  /** True when the viewer has not joined the study; text is then empty. */
  locked?: boolean;
}

/** Input for buildFindingsFeed. */
export interface FindingsFeedInput {
  studies: ResearchStudy[];
  joinedIds: string[];
  floor: number;
  konsulinOrgId: string;
  batchesByStudy?: Record<string, readonly ResearchBatch[]>;
}

/** True when the study is sponsored by the Konsulin organization (or unsponsored). */
function isKonsulin(study: ResearchStudy, orgId: string): boolean {
  const ref = study.sponsor?.reference;
  if (!orgId) return !ref;
  return ref === `Organization/${orgId}`;
}

/** 1-based batch index of a finding's batch, or undefined when unmapped. */
function batchIndexOf(
  batchId: string | undefined,
  batches: readonly ResearchBatch[] | undefined
): number | undefined {
  if (!batchId || !batches) return undefined;
  const index = batches.findIndex(batch => batch.id === batchId);
  return index === -1 ? undefined : index + 1;
}

/** Map a study's findings to feed items, applying lock and count floor rules. */
function itemsOf(
  study: ResearchStudy,
  floor: number,
  orgId: string,
  joined: boolean,
  batches: readonly ResearchBatch[] | undefined
): FindingsFeedItem[] {
  const groupName = isKonsulin(study, orgId)
    ? undefined
    : study.sponsor?.display;
  return readFindings(study).map(f => ({
    studyId: study.id ?? '',
    studyTitle: study.title ?? '',
    groupName,
    text: joined ? f.text : '',
    time: f.time,
    participantCount:
      f.participantCount !== undefined && f.participantCount >= floor
        ? f.participantCount
        : undefined,
    batchIndex: batchIndexOf(f.batchId, batches),
    locked: !joined
  }));
}

/**
 * Build the findings feed: joined studies first, each group newest first.
 *
 * @param input - Studies, joined study ids, count floor and Konsulin org id
 * @returns Feed items; participantCount is set only at or above the floor
 */
export function buildFindingsFeed(
  input: FindingsFeedInput
): FindingsFeedItem[] {
  const { studies, joinedIds, floor, konsulinOrgId, batchesByStudy } = input;
  const all = studies.flatMap(s => {
    const joined = joinedIds.includes(s.id ?? '');
    const batches = batchesByStudy?.[s.id ?? ''];
    return itemsOf(s, floor, konsulinOrgId, joined, batches).map(item => ({
      item,
      joined
    }));
  });
  /** Newest first comparator on the finding time. */
  const byTime = (a: FindingsFeedItem, b: FindingsFeedItem): number =>
    Date.parse(b.time) - Date.parse(a.time);
  /** Feed items for one joined state, sorted newest first. */
  const pick = (j: boolean): FindingsFeedItem[] =>
    all
      .filter(x => x.joined === j)
      .map(x => x.item)
      .toSorted(byTime);
  return [...pick(true), ...pick(false)];
}
