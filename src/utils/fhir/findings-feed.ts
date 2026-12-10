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
  /** Batch the finding belongs to, when it was posted under one. */
  batchId?: string;
  /** Thread the finding belongs to; one per batch, unique for legacy findings. */
  threadId?: string;
  /** Number of posts in the finding's thread. */
  threadSize?: number;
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

/** Thread id for a finding: the study and batch, or its note id when legacy. */
function threadIdOf(
  studyId: string,
  batchId: string | undefined,
  noteId: string
): string {
  return batchId ? `${studyId}:${batchId}` : `${studyId}:${noteId}`;
}

/** Map a study's findings to feed items, applying lock and count floor rules. */
function itemsOf(
  study: ResearchStudy,
  floor: number,
  orgId: string,
  joined: boolean,
  batches: readonly ResearchBatch[] | undefined
): FindingsFeedItem[] {
  const studyId = study.id ?? '';
  const groupName = isKonsulin(study, orgId)
    ? undefined
    : study.sponsor?.display;
  const findings = readFindings(study);
  const threadSizes = new Map<string, number>();
  for (const f of findings) {
    if (!f.batchId) continue;
    threadSizes.set(f.batchId, (threadSizes.get(f.batchId) ?? 0) + 1);
  }
  return findings.map(f => ({
    studyId,
    studyTitle: study.title ?? '',
    groupName,
    text: joined ? f.text : '',
    time: f.time,
    participantCount:
      f.participantCount !== undefined && f.participantCount >= floor
        ? f.participantCount
        : undefined,
    batchIndex: batchIndexOf(f.batchId, batches),
    batchId: f.batchId,
    threadId: threadIdOf(studyId, f.batchId, f.id),
    threadSize: f.batchId ? (threadSizes.get(f.batchId) ?? 1) : 1,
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

/**
 * Count the distinct threads in a findings feed, not the individual posts.
 *
 * @param items - Feed items carrying threadId
 * @returns Number of distinct thread ids
 */
export function countThreads(items: readonly FindingsFeedItem[]): number {
  const ids = items
    .map(item => item.threadId)
    .filter((id): id is string => id !== undefined);
  return new Set(ids).size;
}
