/* eslint-disable max-lines -- count hooks share one cache snapshot policy; splitting them is out of scope here */
import {
  getRetryDelayMs,
  isNetworkError,
  isRateLimited,
  MAX_RETRY_COUNT
} from '@/lib/api-retry';
import { getStatus } from '@/lib/connectivity';
import { FhirSystems } from '@/utils/fhir/extensions';
import { toCanonicalQuestionnaireUrl } from '@/utils/fhir/questionnaire-url';
import {
  BATCH_COMPLETE_CODE,
  STUDY_JOINED_CODE
} from '@/utils/fhir/research-tags';
import {
  useQuery,
  useQueryClient,
  type QueryClient
} from '@tanstack/react-query';
import type { Bundle } from 'fhir/r4';
import { useMemo } from 'react';
import type { ApiClient } from '../api';
import { apiRequest } from '../api-request';
import {
  CountBatchError,
  fetchCountBatch,
  type CountRequest
} from './research-count-batch';

/** Minimum visible completion total to avoid re-identifying individuals. */
export const COMPLETION_COUNT_FLOOR = 5;

/** How long count queries stay fresh before refetching. */
const COUNT_STALE_TIME = 30 * 60_000;

/** Counts shared by a single research batch. */
export interface BatchCounts {
  responses: number;
  completions: number;
}

/** Minimal batch window needed to decide whether a batch has started. */
export interface ManageStudyBatch {
  id: string;
  /** Batch window start, yyyy-mm-dd. */
  start: string;
}

/** Counts shown on the researcher manage page, from one batch request. */
export interface ManageStudyCounts {
  participants: number | null;
  responses: number | null;
  batches: Map<string, BatchCounts | null>;
  isPending: boolean;
}

/** Successful or partial totals stored in the manage count query cache. */
interface ManageStudyCountTotals {
  participants: number | null;
  responses: number | null;
  batches: Map<string, BatchCounts | null>;
}

/** Counts shown on one researcher study card, from one batch request. */
export interface StudyCardCounts {
  responses: number;
  completions: number;
  participants: number;
  /** True while the card batch is still in flight. */
  isPending: boolean;
  /** True when the card batch query failed. */
  isError: boolean;
}

/** Options controlling the per-card count batch. */
export interface StudyCardCountOptions {
  /** False suppresses the request entirely. */
  enabled?: boolean;
  /** False omits the completion entry (the focus batch has not started). */
  includeCompletions?: boolean;
}

/** Counts returned by the card batch, without the pending flag. */
interface StudyCardCountTotals {
  responses: number;
  completions: number;
  participants: number;
}

/** Number of weekly buckets in the strip sparkline window. */
const TREND_WEEK_COUNT = 8;

/** Completed response totals for the current and previous week. */
export interface ResponseTrend {
  thisWeek: number;
  lastWeek: number;
  /** Completed responses per weekly bucket, newest first. */
  weekly: number[];
  /** True while the trend batch is still in flight. */
  isPending: boolean;
  /** True when the trend batch query failed. */
  isError: boolean;
}

/** Totals returned by the trend batch, without the pending flag. */
interface ResponseTrendTotals {
  thisWeek: number;
  lastWeek: number;
  weekly: number[];
}

/** Encodes a `_tag` token as `encodeURIComponent(system|code)`. */
function tagToken(system: string, code: string): string {
  return encodeURIComponent(`${system}|${code}`);
}

/** True when the browser reports itself offline; skips bundle requests. */
function isOffline(): boolean {
  if (getStatus() === 'offline') return true;
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Fetches the completed response total for a research batch.
 *
 * @param batchId - Research batch id.
 * @param client - Optional API client.
 * @returns Completed response count.
 */
async function fetchBatchResponsesTotal(
  batchId: string,
  client?: ApiClient
): Promise<number> {
  const batchTag = tagToken(FhirSystems.researchBatch, batchId);
  const data = await apiRequest<Bundle>(
    'GET',
    `/fhir/QuestionnaireResponse?_tag=${batchTag}&status=completed&_summary=count`,
    { client }
  );
  return data.total ?? 0;
}

/**
 * Fetches the completed milestone total for a research batch.
 *
 * @param batchId - Research batch id.
 * @param client - Optional API client.
 * @returns Completion count.
 */
async function fetchBatchCompletionsTotal(
  batchId: string,
  client?: ApiClient
): Promise<number> {
  const batchTag = tagToken(FhirSystems.researchBatch, batchId);
  const milestoneTag = tagToken(
    FhirSystems.researchMilestone,
    BATCH_COMPLETE_CODE
  );
  const data = await apiRequest<Bundle>(
    'GET',
    `/fhir/QuestionnaireResponse?_tag=${batchTag}&_tag=${milestoneTag}&status=completed&_summary=count`,
    { client }
  );
  return data.total ?? 0;
}

/**
 * Fetches the joined-participant total for a study.
 *
 * @param studyId - ResearchStudy id.
 * @param client - Optional API client.
 * @returns Participant count.
 */
async function fetchStudyParticipantTotal(
  studyId: string,
  client?: ApiClient
): Promise<number> {
  const data = await apiRequest<Bundle>(
    'GET',
    studyJoinedCountPath([studyId]),
    { client }
  );
  return data.total ?? 0;
}

/**
 * Fetches the completed response total for a study.
 *
 * @param studyId - ResearchStudy id.
 * @param client - Optional API client.
 * @returns Completed response count.
 */
async function fetchStudyResponseTotal(
  studyId: string,
  client?: ApiClient
): Promise<number> {
  const studyTag = tagToken(FhirSystems.researchStudy, studyId);
  const data = await apiRequest<Bundle>(
    'GET',
    `/fhir/QuestionnaireResponse?_tag=${studyTag}&status=completed&_summary=count`,
    { client }
  );
  return data.total ?? 0;
}

/**
 * Fetches completion counts per questionnaire.
 *
 * @param questionnaireIds - Bare questionnaire ids.
 * @param client - Optional API client.
 * @returns Map of questionnaire id to completion count.
 */
async function fetchPerQuestionnaireCounts(
  questionnaireIds: readonly string[],
  client?: ApiClient
): Promise<PerQuestionnaireCounts> {
  const entries = await Promise.all(
    questionnaireIds.map(async (id): Promise<[string, number] | null> => {
      const canonical = toCanonicalQuestionnaireUrl(id);
      if (!canonical) return null;
      const data = await apiRequest<{ total?: number }>(
        'GET',
        `/fhir/QuestionnaireResponse?_summary=count&questionnaire=${canonical}`,
        { client }
      );
      return [id, data.total ?? 0];
    })
  );
  return new Map(
    entries.filter((entry): entry is [string, number] => entry !== null)
  );
}

/**
 * Decides whether a failed count bundle is worth retrying.
 *
 * @param failureCount - Retries already attempted.
 * @param error - The failure from the batch request.
 * @returns True when another attempt should run.
 */
function shouldRetryCountBundle(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_RETRY_COUNT || isOffline()) return false;
  if (error instanceof CountBatchError) return error.retryable;
  if (isNetworkError(error) || isRateLimited(error)) return true;
  const status = (error as { response?: { status?: unknown } }).response
    ?.status;
  return typeof status === 'number' && status >= 500;
}

/** Reads a finite searchset total from a batch entry resource. */
function readFiniteTotal(resource: unknown): number | null {
  if (typeof resource !== 'object' || resource === null) return null;
  const total = (resource as { total?: unknown }).total;
  return typeof total === 'number' && Number.isFinite(total) ? total : null;
}

/**
 * Fetches manage-page count queries in one UI-priority batch.
 *
 * Failed entries map to null instead of zero so unavailable numbers stay
 * distinct from real zeros.
 *
 * @param requests - Relative count queries to send.
 * @returns Per-key finite totals, or null for a failed entry.
 */
async function fetchManageCountBatch(
  requests: readonly CountRequest[]
): Promise<Map<string, number | null>> {
  const bundle: Bundle = {
    resourceType: 'Bundle',
    type: 'batch',
    entry: requests.map(request => ({
      request: { method: 'GET', url: request.url }
    }))
  };
  const response = await apiRequest<Bundle>('POST', '/fhir', {
    body: bundle,
    priority: 'background'
  });
  const entries = response.entry ?? [];
  if (entries.length !== requests.length) {
    throw new Error(
      `Count batch entry count mismatch: expected ${requests.length}, received ${entries.length}`
    );
  }
  const totals = new Map<string, number | null>();
  requests.forEach((request, index) => {
    const entry = entries[index];
    const code = Number.parseInt(entry.response?.status ?? '', 10);
    totals.set(
      request.key,
      code === 200 ? readFiniteTotal(entry.resource) : null
    );
  });
  return totals;
}

/** Builds the all-null totals used before data arrives or without a snapshot. */
function emptyManageTotals(
  batchIds: readonly string[]
): ManageStudyCountTotals {
  const batches = new Map<string, BatchCounts | null>();
  batchIds.forEach(id => {
    batches.set(id, null);
  });
  return { participants: null, responses: null, batches };
}

/** Shared retry policy giving the count bundles their own backoff. */
const COUNT_BUNDLE_RETRY = {
  retry: shouldRetryCountBundle,
  retryDelay: (attempt: number, error: unknown) =>
    getRetryDelayMs(attempt, error)
};

/**
 * Returns the snapshot already hydrated into the query cache, if any.
 *
 * @param queryClient - Client hydrating the persisted snapshot.
 * @param queryKey - Key of the count query.
 * @returns The cached totals, or undefined when none were restored.
 */
function readSnapshot<T>(
  queryClient: QueryClient,
  queryKey: readonly unknown[]
): T | undefined {
  return queryClient.getQueryData<T>(queryKey);
}

/** Shifts an ISO `YYYY-MM-DD` date by a number of UTC days. */
function shiftIsoDate(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Fetches completed responses and completions for a research batch.
 *
 * @param batchId - Research batch id, or undefined to skip both queries.
 * @returns Counts for responses and completions, zero while pending.
 */
export function useBatchCounts(batchId: string | undefined): BatchCounts {
  const enabled = Boolean(batchId);

  const responsesQuery = useQuery({
    queryKey: ['research-counts', 'batch', 'responses', batchId],
    enabled,
    staleTime: COUNT_STALE_TIME,
    queryFn: (): Promise<number> =>
      batchId ? fetchBatchResponsesTotal(batchId) : Promise.resolve(0)
  });

  const completionsQuery = useQuery({
    queryKey: ['research-counts', 'batch', 'completions', batchId],
    enabled,
    staleTime: COUNT_STALE_TIME,
    queryFn: (): Promise<number> =>
      batchId ? fetchBatchCompletionsTotal(batchId) : Promise.resolve(0)
  });

  return {
    responses: responsesQuery.data ?? 0,
    completions: completionsQuery.data ?? 0
  };
}

/**
 * Fetches completed response totals for the last eight weeks across studies.
 * Sends one count entry per weekly bucket in one read-only FHIR batch request.
 *
 * @param studyIds - Research study ids; an empty list disables the query.
 * @param today - Today's date in `YYYY-MM-DD` form.
 * @returns Weekly counts, this and last week totals plus the pending flag.
 */
export function useResponseTrend(
  studyIds: string[],
  today: string
): ResponseTrend {
  const ids = useMemo(
    () => [...new Set(studyIds)].toSorted((a, b) => a.localeCompare(b)),
    [studyIds]
  );
  const enabled = ids.length > 0;
  const tagList = ids
    .map(id => tagToken(FhirSystems.researchStudy, id))
    .join(',');
  const weekStart = shiftIsoDate(today, -6);

  const weekStarts = useMemo(() => {
    return Array.from({ length: TREND_WEEK_COUNT }, (_, index) => ({
      key: `week-${index}`,
      start: shiftIsoDate(today, -6 - index * 7),
      end: index === 0 ? null : shiftIsoDate(today, 1 - index * 7)
    }));
  }, [today]);

  const requests = useMemo<CountRequest[]>(() => {
    if (!enabled) return [];
    return weekStarts.map(({ key, start, end }) => {
      const base = `/QuestionnaireResponse?_tag=${tagList}&status=completed&authored=ge${start}`;
      const url =
        end === null
          ? `${base}&_summary=count`
          : `${base}&authored=lt${end}&_summary=count`;
      return { key, url };
    });
  }, [enabled, tagList, weekStarts]);

  const queryClient = useQueryClient();
  const queryKey = ['research-counts', 'trend', tagList, weekStart] as const;

  const query = useQuery({
    queryKey,
    enabled,
    staleTime: COUNT_STALE_TIME,
    ...COUNT_BUNDLE_RETRY,
    queryFn: async (): Promise<ResponseTrendTotals> => {
      const snapshot = readSnapshot<ResponseTrendTotals>(queryClient, queryKey);
      if (isOffline()) {
        return snapshot ?? { thisWeek: 0, lastWeek: 0, weekly: [] };
      }
      try {
        const totals = await fetchCountBatch(requests, 'interactive');
        const totalOf = (key: string): number =>
          totals.find(entry => entry.key === key)?.total ?? 0;
        const weekly = weekStarts.map(week => totalOf(week.key));
        return {
          thisWeek: weekly[0] ?? 0,
          lastWeek: weekly[1] ?? 0,
          weekly
        };
      } catch (error) {
        if (isOffline() && snapshot) return snapshot;
        throw error;
      }
    }
  });

  return {
    thisWeek: query.data?.thisWeek ?? 0,
    lastWeek: query.data?.lastWeek ?? 0,
    weekly: query.data?.weekly ?? [],
    isPending: enabled && query.isPending,
    isError: query.isError
  };
}

/**
 * Masks a completion total below the k-anonymity floor.
 *
 * @param total - Raw completion count.
 * @param floor - Minimum total worth showing.
 * @returns The total when it meets the floor, otherwise null.
 */
export function withKAnonymityFloor(
  total: number,
  floor: number = COMPLETION_COUNT_FLOOR
): number | null {
  return total >= floor ? total : null;
}

/**
 * Builds the count path for participants who completed at least one batch.
 *
 * @param studyIds - Research study ids to include.
 * @returns The QuestionnaireResponse `_summary=count` request path.
 */
export function studyJoinedCountPath(studyIds: readonly string[]): string {
  const studyTags = studyIds
    .map(id => tagToken(FhirSystems.researchStudy, id))
    .join(',');
  const joinedTag = tagToken(FhirSystems.researchMilestone, STUDY_JOINED_CODE);
  return `/fhir/QuestionnaireResponse?_tag=${studyTags}&_tag=${joinedTag}&status=completed&_summary=count`;
}

/**
 * Builds the FHIR-relative joined-participant count path for study ids.
 *
 * @param studyIds - Research study ids to include.
 * @returns The relative QuestionnaireResponse `_summary=count` request path.
 */
export function studyJoinedCountQuery(studyIds: readonly string[]): string {
  const studyTags = studyIds
    .map(id => tagToken(FhirSystems.researchStudy, id))
    .join(',');
  const joinedTag = tagToken(FhirSystems.researchMilestone, STUDY_JOINED_CODE);
  return `/QuestionnaireResponse?_tag=${studyTags}&_tag=${joinedTag}&status=completed&_summary=count`;
}

/**
 * Fetches the participant count for a single study.
 *
 * @param studyId - ResearchStudy id, or undefined to skip the query.
 * @param options - Optional query flags; `enabled: false` suppresses the request.
 * @returns React Query result whose data is the participant count.
 */
export function useStudyParticipantCount(
  studyId: string | undefined,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: ['research-counts', 'study-participant', studyId],
    enabled: Boolean(studyId) && (options?.enabled ?? true),
    staleTime: COUNT_STALE_TIME,
    queryFn: (): Promise<number> =>
      studyId ? fetchStudyParticipantTotal(studyId) : Promise.resolve(0)
  });
}

/**
 * Fetches the completed response count for a single study.
 *
 * @param studyId - ResearchStudy id, or undefined to skip the query.
 * @param options - Optional query flags; `enabled: false` suppresses the request.
 * @returns React Query result whose data is the completed response total.
 */
export function useStudyResponseCount(
  studyId: string | undefined,
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: ['research-counts', 'study-response', studyId],
    enabled: Boolean(studyId) && (options?.enabled ?? true),
    staleTime: COUNT_STALE_TIME,
    queryFn: (): Promise<number> =>
      studyId ? fetchStudyResponseTotal(studyId) : Promise.resolve(0)
  });
}

/**
 * Fetches the three counts a researcher study card shows in one batch.
 *
 * @param studyId - ResearchStudy id for the participant count.
 * @param batchId - Focus batch id, or undefined when no batch started.
 * @param options - Optional enabled and completion-entry flags.
 * @returns The three counts plus the pending flag, zero while pending.
 */
export function useStudyCardCounts(
  studyId: string | undefined,
  batchId: string | undefined,
  options?: StudyCardCountOptions
): StudyCardCounts {
  const includeCompletions =
    Boolean(batchId) && (options?.includeCompletions ?? true);
  const enabled = Boolean(studyId || batchId) && (options?.enabled ?? true);

  const requests = useMemo<CountRequest[]>(() => {
    const list: CountRequest[] = [];
    if (batchId) {
      const batchTag = tagToken(FhirSystems.researchBatch, batchId);
      list.push({
        key: 'responses',
        url: `/QuestionnaireResponse?_tag=${batchTag}&status=completed&_summary=count`
      });
      if (includeCompletions) {
        const milestoneTag = tagToken(
          FhirSystems.researchMilestone,
          BATCH_COMPLETE_CODE
        );
        list.push({
          key: 'completions',
          url: `/QuestionnaireResponse?_tag=${batchTag}&_tag=${milestoneTag}&status=completed&_summary=count`
        });
      }
    }
    if (studyId) {
      list.push({ key: 'participants', url: studyJoinedCountQuery([studyId]) });
    }
    return list;
  }, [batchId, includeCompletions, studyId]);

  const queryClient = useQueryClient();
  const queryKey = [
    'research-counts',
    'card',
    studyId,
    batchId,
    includeCompletions
  ] as const;

  const query = useQuery({
    queryKey,
    enabled,
    staleTime: COUNT_STALE_TIME,
    ...COUNT_BUNDLE_RETRY,
    queryFn: async (): Promise<StudyCardCountTotals> => {
      const empty: StudyCardCountTotals = {
        responses: 0,
        completions: 0,
        participants: 0
      };
      const snapshot = readSnapshot<StudyCardCountTotals>(
        queryClient,
        queryKey
      );
      if (isOffline()) return snapshot ?? empty;
      try {
        const totals = await fetchCountBatch(requests, 'background');
        const totalOf = (key: string): number =>
          totals.find(entry => entry.key === key)?.total ?? 0;
        return {
          responses: totalOf('responses'),
          completions: totalOf('completions'),
          participants: totalOf('participants')
        };
      } catch (error) {
        if (isOffline() && snapshot) return snapshot;
        throw error;
      }
    }
  });

  return {
    responses: query.data?.responses ?? 0,
    completions: query.data?.completions ?? 0,
    participants: query.data?.participants ?? 0,
    isPending: enabled && query.isPending,
    isError: query.isError
  };
}

/**
 * Fetches every manage-page count in one read-only batch request.
 *
 * Study participant and response counts are joined with the response and
 * completion counts of every batch whose start date is on or before `today`.
 * Batches starting after `today` contribute no entries. Missing or failed
 * entries yield null, while a reported zero stays zero.
 *
 * @param studyId - ResearchStudy id, or undefined to skip the request.
 * @param batches - Study batches with id and start date.
 * @param today - Reference date in `YYYY-MM-DD` form.
 * @returns Study counts, per-batch counts, and the pending flag.
 */
export function useManageStudyCounts(
  studyId: string | undefined,
  batches: readonly ManageStudyBatch[],
  today: string
): ManageStudyCounts {
  const startedBatches = useMemo(
    () => batches.filter(batch => batch.start <= today),
    [batches, today]
  );
  const startedIds = useMemo(
    () => startedBatches.map(batch => batch.id),
    [startedBatches]
  );
  const enabled = Boolean(studyId);

  const requests = useMemo<CountRequest[]>(() => {
    const list: CountRequest[] = [];
    if (studyId) {
      list.push({ key: 'participants', url: studyJoinedCountQuery([studyId]) });
      const studyTag = tagToken(FhirSystems.researchStudy, studyId);
      list.push({
        key: 'responses',
        url: `/QuestionnaireResponse?_tag=${studyTag}&status=completed&_summary=count`
      });
    }
    startedBatches.forEach(batch => {
      const batchTag = tagToken(FhirSystems.researchBatch, batch.id);
      const milestoneTag = tagToken(
        FhirSystems.researchMilestone,
        BATCH_COMPLETE_CODE
      );
      list.push(
        {
          key: `batch:${batch.id}:responses`,
          url: `/QuestionnaireResponse?_tag=${batchTag}&status=completed&_summary=count`
        },
        {
          key: `batch:${batch.id}:completions`,
          url: `/QuestionnaireResponse?_tag=${batchTag}&_tag=${milestoneTag}&status=completed&_summary=count`
        }
      );
    });
    return list;
  }, [startedBatches, studyId]);

  const queryClient = useQueryClient();
  const queryKey = ['research-counts', 'manage', studyId, startedIds] as const;

  const query = useQuery({
    queryKey,
    enabled,
    staleTime: COUNT_STALE_TIME,
    ...COUNT_BUNDLE_RETRY,
    queryFn: async (): Promise<ManageStudyCountTotals> => {
      const snapshot = readSnapshot<ManageStudyCountTotals>(
        queryClient,
        queryKey
      );
      const fallback = emptyManageTotals(startedIds);
      if (isOffline()) return snapshot ?? fallback;
      try {
        if (requests.length === 0) return fallback;
        const totals = await fetchManageCountBatch(requests);
        const batchMap = new Map<string, BatchCounts | null>();
        startedIds.forEach(id => {
          const responses = totals.get(`batch:${id}:responses`) ?? null;
          const completions = totals.get(`batch:${id}:completions`) ?? null;
          if (responses === null || completions === null) {
            batchMap.set(id, null);
            return;
          }
          batchMap.set(id, { responses, completions });
        });
        return {
          participants: totals.get('participants') ?? null,
          responses: totals.get('responses') ?? null,
          batches: batchMap
        };
      } catch (error) {
        if (isOffline() && snapshot) return snapshot;
        throw error;
      }
    }
  });

  const data = query.data;
  const batchesResult = data?.batches ?? emptyManageTotals(startedIds).batches;

  return {
    participants: data?.participants ?? null,
    responses: data?.responses ?? null,
    batches: batchesResult,
    isPending: enabled && query.isPending
  };
}

/** Per-questionnaire completion counts map. */
export type PerQuestionnaireCounts = Map<string, number>;

/**
 * Fetches completion counts per questionnaire for researcher view.
 *
 * @param questionnaireIds - Bare questionnaire ids in the batch.
 * @returns React Query result with a Map of questionnaire id to count.
 */
export function usePerQuestionnaireCounts(questionnaireIds: string[]) {
  const ids = useMemo(
    () => [...new Set(questionnaireIds)].toSorted((a, b) => a.localeCompare(b)),
    [questionnaireIds]
  );

  return useQuery({
    queryKey: ['research-counts', 'per-questionnaire', ids],
    enabled: ids.length > 0,
    staleTime: COUNT_STALE_TIME,
    queryFn: (): Promise<PerQuestionnaireCounts> =>
      fetchPerQuestionnaireCounts(ids)
  });
}
