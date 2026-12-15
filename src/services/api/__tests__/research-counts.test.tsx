import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { Bundle } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
// skipcq: JS-C1003 — namespace import is deliberate: the test asserts this module surface no longer exposes two hooks, which a named import cannot express
import * as researchCounts from '../research-counts';
import {
  COMPLETION_COUNT_FLOOR,
  studyJoinedCountPath,
  studyJoinedCountQuery,
  useBatchCounts,
  useManageStudyCounts,
  usePerQuestionnaireCounts,
  useResponseTrend,
  useStudyCardCounts,
  useStudyParticipantCount,
  useStudyResponseCount,
  withKAnonymityFloor
} from '../research-counts';

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

vi.mock('@/lib/connectivity', () => ({
  getStatus: vi.fn(() => 'stable')
}));

import { getStatus } from '@/lib/connectivity';
import { getAPI } from '@/services/api';

const mockAxios = { get: vi.fn(), post: vi.fn() };

/** Builds a batch-response bundle with one searchset total per entry. */
function makeBatchResponse(totals: number[]): Bundle {
  return {
    resourceType: 'Bundle',
    type: 'batch-response',
    entry: totals.map(total => ({
      response: { status: '200' },
      resource: { resourceType: 'Bundle', type: 'searchset', total }
    }))
  };
}

function makeWrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
}

const CANONICAL = 'https://konsulin.care/fhir/Questionnaire';
const THIRTY_MINUTES = 30 * 60_000;

describe('withKAnonymityFloor', () => {
  it('returns totals at or above the floor', () => {
    expect(withKAnonymityFloor(42)).toBe(42);
    expect(withKAnonymityFloor(5)).toBe(5);
  });

  it('returns null below the floor', () => {
    expect(withKAnonymityFloor(4)).toBeNull();
    expect(withKAnonymityFloor(0)).toBeNull();
    expect(withKAnonymityFloor(COMPLETION_COUNT_FLOOR - 1)).toBeNull();
  });

  it('honors a custom floor', () => {
    expect(withKAnonymityFloor(9, 10)).toBeNull();
    expect(withKAnonymityFloor(10, 10)).toBe(10);
  });
});

describe('research-counts exports', () => {
  it('no longer exports useStudyCompletionCounts', () => {
    expect(researchCounts).not.toHaveProperty('useStudyCompletionCounts');
  });

  it('no longer exports useBatchParticipantCount', () => {
    expect(researchCounts).not.toHaveProperty('useBatchParticipantCount');
  });

  it('no longer exports useBatchCompletions', () => {
    expect(researchCounts).not.toHaveProperty('useBatchCompletions');
  });
});

describe('usePerQuestionnaireCounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('returns a map of questionnaire id to count', async () => {
    mockAxios.get.mockResolvedValue({ data: { total: 7 } });

    const { result } = renderHook(
      () => usePerQuestionnaireCounts(['phq2', 'soap']),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });

    expect(result.current.data).toEqual(
      new Map([
        ['phq2', 7],
        ['soap', 7]
      ])
    );
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_summary=count&questionnaire=${CANONICAL}/phq2`
    );
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_summary=count&questionnaire=${CANONICAL}/soap`
    );
  });

  it('issues every request before any response resolves', async () => {
    const pending: Array<(value: unknown) => void> = [];
    mockAxios.get.mockImplementation(
      () =>
        new Promise(resolve => {
          pending.push(resolve);
        })
    );

    const { result } = renderHook(
      () => usePerQuestionnaireCounts(['phq2', 'soap', 'gad7']),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(mockAxios.get).toHaveBeenCalledTimes(3);
    });
    expect(pending).toHaveLength(3);
    expect(result.current.data).toBeUndefined();

    pending.forEach(resolve => resolve({ data: { total: 1 } }));
    await waitFor(() => {
      expect(result.current.data?.size).toBe(3);
    });
  });

  it('uses a 30-minute staleTime', async () => {
    mockAxios.get.mockResolvedValue({ data: { total: 1 } });

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => usePerQuestionnaireCounts(['phq2']), {
      wrapper: makeWrapper(queryClient)
    });

    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });

    const query = queryClient
      .getQueryCache()
      .find({ queryKey: ['research-counts', 'per-questionnaire', ['phq2']] });
    expect(query?.observers[0]?.options.staleTime).toBe(THIRTY_MINUTES);
  });

  it('does not query when no questionnaire ids are given', () => {
    const { result } = renderHook(() => usePerQuestionnaireCounts([]), {
      wrapper: makeWrapper(makeQueryClient())
    });

    expect(result.current.isPending).toBe(true);
    expect(mockAxios.get).not.toHaveBeenCalled();
  });
});

describe('useStudyParticipantCount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('returns participant count for a study', async () => {
    mockAxios.get.mockResolvedValue({ data: { total: 7 } });

    const { result } = renderHook(() => useStudyParticipantCount('study-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current.data).toBe(7);
    });

    expect(mockAxios.get).toHaveBeenCalledWith(
      '/fhir/QuestionnaireResponse?_tag=http%3A%2F%2Fkonsulin.care%2Ffhir%2FCodeSystem%2Fresearch-study%7Cstudy-1&_tag=http%3A%2F%2Fkonsulin.care%2Ffhir%2FCodeSystem%2Fresearch-milestone%7Cstudy-joined&status=completed&_summary=count'
    );
  });

  it('uses a 30-minute staleTime', async () => {
    mockAxios.get.mockResolvedValue({ data: { total: 7 } });

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useStudyParticipantCount('study-1'), {
      wrapper: makeWrapper(queryClient)
    });

    await waitFor(() => {
      expect(result.current.data).toBe(7);
    });

    const query = queryClient
      .getQueryCache()
      .find({ queryKey: ['research-counts', 'study-participant', 'study-1'] });
    expect(query?.observers[0]?.options.staleTime).toBe(THIRTY_MINUTES);
  });

  it('does not query when studyId is undefined', () => {
    const { result } = renderHook(() => useStudyParticipantCount(undefined), {
      wrapper: makeWrapper(makeQueryClient())
    });

    expect(result.current.isPending).toBe(true);
    expect(mockAxios.get).not.toHaveBeenCalled();
  });

  it('does not query when enabled is false', () => {
    const { result } = renderHook(
      () => useStudyParticipantCount('study-1', { enabled: false }),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    expect(result.current.isPending).toBe(true);
    expect(mockAxios.get).not.toHaveBeenCalled();
  });
});

describe('useStudyResponseCount', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('returns the completed response total from one study-tagged count request', async () => {
    mockAxios.get.mockResolvedValue({ data: { total: 23 } });

    const { result } = renderHook(() => useStudyResponseCount('study-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current.data).toBe(23);
    });

    expect(mockAxios.get).toHaveBeenCalledTimes(1);
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_tag=${studyTag('study-1')}&status=completed&_summary=count`
    );
  });

  it('uses a 30-minute staleTime', async () => {
    mockAxios.get.mockResolvedValue({ data: { total: 23 } });

    const queryClient = makeQueryClient();
    const { result } = renderHook(() => useStudyResponseCount('study-1'), {
      wrapper: makeWrapper(queryClient)
    });

    await waitFor(() => {
      expect(result.current.data).toBe(23);
    });

    const query = queryClient
      .getQueryCache()
      .find({ queryKey: ['research-counts', 'study-response', 'study-1'] });
    expect(query?.observers[0]?.options.staleTime).toBe(THIRTY_MINUTES);
  });

  it('does not query when studyId is undefined', () => {
    const { result } = renderHook(() => useStudyResponseCount(undefined), {
      wrapper: makeWrapper(makeQueryClient())
    });

    expect(result.current.isPending).toBe(true);
    expect(mockAxios.get).not.toHaveBeenCalled();
  });

  it('does not query when enabled is false', () => {
    const { result } = renderHook(
      () => useStudyResponseCount('study-1', { enabled: false }),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    expect(result.current.isPending).toBe(true);
    expect(mockAxios.get).not.toHaveBeenCalled();
  });
});

const BATCH_SYSTEM = 'http://konsulin.care/fhir/CodeSystem/research-batch';
const STUDY_SYSTEM = 'http://konsulin.care/fhir/CodeSystem/research-study';
const MILESTONE_SYSTEM =
  'http://konsulin.care/fhir/CodeSystem/research-milestone';
const batchTag = (id: string) => encodeURIComponent(`${BATCH_SYSTEM}|${id}`);
const studyTag = (id: string) => encodeURIComponent(`${STUDY_SYSTEM}|${id}`);
const milestoneTag = encodeURIComponent(`${MILESTONE_SYSTEM}|batch-complete`);

describe('studyJoinedCountPath', () => {
  it('joins several study tag tokens with commas into one _tag parameter', () => {
    const joined = encodeURIComponent(`${MILESTONE_SYSTEM}|study-joined`);
    const tags = [studyTag('study-1'), studyTag('study-2')].join(',');

    expect(studyJoinedCountPath(['study-1', 'study-2'])).toBe(
      `/fhir/QuestionnaireResponse?_tag=${tags}&_tag=${joined}&status=completed&_summary=count`
    );
  });

  it('provides a relative query for batch entries', () => {
    const joined = encodeURIComponent(`${MILESTONE_SYSTEM}|study-joined`);
    const tags = [studyTag('study-1'), studyTag('study-2')].join(',');

    expect(studyJoinedCountQuery(['study-1', 'study-2'])).toBe(
      `/QuestionnaireResponse?_tag=${tags}&_tag=${joined}&status=completed&_summary=count`
    );
  });
});

describe('useBatchCounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('issues batch tag count queries and returns responses and completions', async () => {
    mockAxios.get.mockImplementation((url: string) =>
      Promise.resolve({
        data: { total: url.includes(`_tag=${milestoneTag}`) ? 4 : 12 }
      })
    );

    const { result } = renderHook(() => useBatchCounts('batch-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current).toEqual({ responses: 12, completions: 4 });
    });

    const tag = batchTag('batch-1');
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_tag=${tag}&status=completed&_summary=count`
    );
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_tag=${tag}&_tag=${milestoneTag}&status=completed&_summary=count`
    );
  });

  it('does not query when the id is undefined', () => {
    const { result } = renderHook(() => useBatchCounts(undefined), {
      wrapper: makeWrapper(makeQueryClient())
    });

    expect(result.current).toEqual({ responses: 0, completions: 0 });
    expect(mockAxios.get).not.toHaveBeenCalled();
  });
});

describe('useResponseTrend', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStatus).mockReturnValue('stable');
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('issues one batch request carrying eight weekly entries and returns weekly totals', async () => {
    mockAxios.post.mockResolvedValue({
      data: makeBatchResponse([9, 5, 4, 3, 2, 1, 0, 0])
    });

    const { result } = renderHook(
      () => useResponseTrend(['study-1', 'study-2'], '2026-02-14'),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current).toEqual({
        thisWeek: 9,
        lastWeek: 5,
        weekly: [9, 5, 4, 3, 2, 1, 0, 0],
        isPending: false,
        isError: false
      });
    });

    const tags = [studyTag('study-1'), studyTag('study-2')].join(',');
    expect(mockAxios.post).toHaveBeenCalledTimes(1);
    const [path, bundle, config] = vi.mocked(mockAxios.post).mock.calls[0] as [
      string,
      Bundle,
      { priority?: string }
    ];
    expect(path).toBe('/fhir');
    expect(bundle).toMatchObject({ resourceType: 'Bundle', type: 'batch' });
    expect(bundle.entry).toHaveLength(8);
    expect(bundle.entry?.map(entry => entry.request?.url)).toEqual([
      `/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2026-02-08&_summary=count`,
      `/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2026-02-01&authored=lt2026-02-08&_summary=count`,
      `/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2026-01-25&authored=lt2026-02-01&_summary=count`,
      `/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2026-01-18&authored=lt2026-01-25&_summary=count`,
      `/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2026-01-11&authored=lt2026-01-18&_summary=count`,
      `/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2026-01-04&authored=lt2026-01-11&_summary=count`,
      `/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2025-12-28&authored=lt2026-01-04&_summary=count`,
      `/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2025-12-21&authored=lt2025-12-28&_summary=count`
    ]);
    expect(config).toMatchObject({ priority: 'interactive' });
    expect(mockAxios.get).not.toHaveBeenCalled();
  });

  it('serves the persisted snapshot instead of posting while offline', async () => {
    vi.mocked(getStatus).mockReturnValue('offline');
    const queryClient = makeQueryClient();
    queryClient.setQueryData(
      ['research-counts', 'trend', studyTag('study-1'), '2026-02-08'],
      { thisWeek: 6, lastWeek: 4 },
      { updatedAt: 0 }
    );

    const { result } = renderHook(
      () => useResponseTrend(['study-1'], '2026-02-14'),
      { wrapper: makeWrapper(queryClient) }
    );

    await waitFor(() => {
      expect(getStatus).toHaveBeenCalled();
    });
    expect(result.current.thisWeek).toBe(6);
    expect(result.current.lastWeek).toBe(4);
    expect(mockAxios.post).not.toHaveBeenCalled();
  });

  it('exposes a pending flag while the batch is in flight', async () => {
    let resolveBatch: (value: unknown) => void = () => undefined;
    mockAxios.post.mockReturnValue(
      new Promise(resolve => {
        resolveBatch = resolve;
      })
    );

    const { result } = renderHook(
      () => useResponseTrend(['study-1'], '2026-02-14'),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    expect(result.current.isPending).toBe(true);

    resolveBatch({ data: makeBatchResponse([3, 2, 1, 1, 0, 0, 0, 0]) });

    await waitFor(() => {
      expect(result.current).toEqual({
        thisWeek: 3,
        lastWeek: 2,
        weekly: [3, 2, 1, 1, 0, 0, 0, 0],
        isPending: false,
        isError: false
      });
    });
  });

  it('reports an error state instead of zero when a trend entry fails', async () => {
    mockAxios.post.mockResolvedValue({
      data: {
        resourceType: 'Bundle',
        type: 'batch-response',
        entry: [
          { response: { status: '400' } },
          ...Array.from({ length: 7 }, () => ({
            response: { status: '200' },
            resource: { total: 0 }
          }))
        ]
      }
    });

    const { result } = renderHook(
      () => useResponseTrend(['study-1'], '2026-02-14'),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(result.current.thisWeek).toBe(0);
    expect(result.current.isPending).toBe(false);
    expect(mockAxios.post).toHaveBeenCalledTimes(1);
  });

  it('does not query when the study list is empty', () => {
    const { result } = renderHook(() => useResponseTrend([], '2026-02-14'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    expect(result.current).toEqual({
      thisWeek: 0,
      lastWeek: 0,
      weekly: [],
      isPending: false,
      isError: false
    });
    expect(mockAxios.post).not.toHaveBeenCalled();
  });
});

describe('useStudyCardCounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStatus).mockReturnValue('stable');
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('posts the card counts in one batch at background priority', async () => {
    mockAxios.post.mockResolvedValue({ data: makeBatchResponse([12, 4, 7]) });

    const { result } = renderHook(
      () => useStudyCardCounts('study-1', 'batch-1'),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current).toEqual({
        responses: 12,
        completions: 4,
        participants: 7,
        isPending: false,
        isError: false
      });
    });

    expect(mockAxios.post).toHaveBeenCalledTimes(1);
    const [path, bundle, config] = vi.mocked(mockAxios.post).mock.calls[0] as [
      string,
      Bundle,
      { priority?: string }
    ];
    expect(path).toBe('/fhir');
    expect(bundle).toMatchObject({ resourceType: 'Bundle', type: 'batch' });
    expect(bundle.entry).toHaveLength(3);
    expect(
      bundle.entry?.every(entry =>
        entry.request?.url?.startsWith('/QuestionnaireResponse?')
      )
    ).toBe(true);
    expect(bundle.entry?.[0]?.request?.url).toBe(
      `/QuestionnaireResponse?_tag=${batchTag('batch-1')}&status=completed&_summary=count`
    );
    expect(bundle.entry?.[2]?.request?.url).toBe(
      `/QuestionnaireResponse?_tag=${studyTag('study-1')}&_tag=${encodeURIComponent(`${MILESTONE_SYSTEM}|study-joined`)}&status=completed&_summary=count`
    );
    expect(config).toMatchObject({ priority: 'background' });
  });

  it('reports an error state instead of zero when a batch entry fails', async () => {
    mockAxios.post.mockResolvedValue({
      data: {
        resourceType: 'Bundle',
        type: 'batch-response',
        entry: [
          {
            response: { status: '400' },
            resource: { resourceType: 'OperationOutcome', issue: [] }
          },
          { response: { status: '200' }, resource: { total: 4 } },
          { response: { status: '200' }, resource: { total: 7 } }
        ]
      }
    });

    const { result } = renderHook(
      () => useStudyCardCounts('study-1', 'batch-1'),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(result.current.responses).toBe(0);
    expect(result.current.isPending).toBe(false);
    expect(mockAxios.post).toHaveBeenCalledTimes(1);
  });

  it('does not retry a non-retryable CountBatchError', async () => {
    mockAxios.post.mockResolvedValue({
      data: {
        resourceType: 'Bundle',
        type: 'batch-response',
        entry: [
          { response: { status: '400' } },
          { response: { status: '200' }, resource: { total: 4 } },
          { response: { status: '200' }, resource: { total: 7 } }
        ]
      }
    });

    const { result } = renderHook(
      () => useStudyCardCounts('study-1', 'batch-1'),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    await new Promise(resolve => setTimeout(resolve, 50));
    expect(mockAxios.post).toHaveBeenCalledTimes(1);
  });

  it('honours Retry-After from a failed response in retryDelay', async () => {
    mockAxios.post.mockResolvedValue({
      data: {
        resourceType: 'Bundle',
        type: 'batch-response',
        entry: [
          { response: { status: '400' } },
          { response: { status: '200' }, resource: { total: 4 } },
          { response: { status: '200' }, resource: { total: 7 } }
        ]
      }
    });

    const queryClient = makeQueryClient();
    const { result } = renderHook(
      () => useStudyCardCounts('study-1', 'batch-1'),
      { wrapper: makeWrapper(queryClient) }
    );

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    const query = queryClient.getQueryCache().find({
      queryKey: ['research-counts', 'card', 'study-1', 'batch-1', true]
    });
    const retryDelay = query?.options.retryDelay as (
      attempt: number,
      error: unknown
    ) => number;
    const rateLimited = Object.assign(new Error('rate limited'), {
      response: { status: 429, headers: { 'retry-after': '5' } }
    });
    expect(retryDelay(0, rateLimited)).toBe(5000);
  });

  it('retries a failed count bundle with backoff', async () => {
    mockAxios.post
      .mockRejectedValueOnce(
        Object.assign(new Error('network down'), { code: 'ERR_NETWORK' })
      )
      .mockResolvedValueOnce({ data: makeBatchResponse([12, 4, 7]) });

    const { result } = renderHook(
      () => useStudyCardCounts('study-1', 'batch-1'),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(
      () => {
        expect(result.current.responses).toBe(12);
      },
      { timeout: 3000 }
    );
    expect(mockAxios.post).toHaveBeenCalledTimes(2);
  });

  it('serves the persisted snapshot when the browser is offline', async () => {
    vi.mocked(getStatus).mockReturnValue('offline');
    const queryClient = makeQueryClient();
    queryClient.setQueryData(
      ['research-counts', 'card', 'study-1', 'batch-1', true],
      { responses: 8, completions: 5, participants: 11 },
      { updatedAt: 0 }
    );

    const { result } = renderHook(
      () => useStudyCardCounts('study-1', 'batch-1'),
      { wrapper: makeWrapper(queryClient) }
    );

    await waitFor(() => {
      expect(getStatus).toHaveBeenCalled();
    });
    expect(result.current.responses).toBe(8);
    expect(result.current.completions).toBe(5);
    expect(result.current.participants).toBe(11);
    expect(result.current.isError).toBe(false);
    expect(mockAxios.post).not.toHaveBeenCalled();
  });
});

describe('useManageStudyCounts', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getStatus).mockReturnValue('stable');
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('returns study and per-batch counts from one batch POST', async () => {
    mockAxios.post.mockResolvedValue({
      data: makeBatchResponse([5, 3, 7, 2, 0, 0])
    });

    const { result } = renderHook(
      () =>
        useManageStudyCounts(
          'study-1',
          [
            { id: 'batch-1', start: '2026-01-01' },
            { id: 'batch-2', start: '2026-02-01' }
          ],
          '2026-02-14'
        ),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });

    expect(result.current.participants).toBe(5);
    expect(result.current.responses).toBe(3);
    expect(result.current.batches.get('batch-1')).toEqual({
      responses: 7,
      completions: 2
    });
    expect(result.current.batches.get('batch-2')).toEqual({
      responses: 0,
      completions: 0
    });
    expect(mockAxios.post).toHaveBeenCalledTimes(1);
    const [path, bundle, config] = vi.mocked(mockAxios.post).mock.calls[0] as [
      string,
      Bundle,
      { priority?: string }
    ];
    expect(path).toBe('/fhir');
    expect(bundle).toMatchObject({ resourceType: 'Bundle', type: 'batch' });
    const joinedTag = encodeURIComponent(`${MILESTONE_SYSTEM}|study-joined`);
    expect(bundle.entry?.map(entry => entry.request?.url)).toEqual([
      `/QuestionnaireResponse?_tag=${studyTag('study-1')}&_tag=${joinedTag}&status=completed&_summary=count`,
      `/QuestionnaireResponse?_tag=${studyTag('study-1')}&status=completed&_summary=count`,
      `/QuestionnaireResponse?_tag=${batchTag('batch-1')}&status=completed&_summary=count`,
      `/QuestionnaireResponse?_tag=${batchTag('batch-1')}&_tag=${milestoneTag}&status=completed&_summary=count`,
      `/QuestionnaireResponse?_tag=${batchTag('batch-2')}&status=completed&_summary=count`,
      `/QuestionnaireResponse?_tag=${batchTag('batch-2')}&_tag=${milestoneTag}&status=completed&_summary=count`
    ]);
    expect(config).toMatchObject({ priority: 'background' });
  });

  it('sends no entries for a batch starting after the reference date', async () => {
    mockAxios.post.mockResolvedValue({
      data: makeBatchResponse([1, 2, 3, 4])
    });

    const { result } = renderHook(
      () =>
        useManageStudyCounts(
          'study-1',
          [
            { id: 'batch-started', start: '2026-02-14' },
            { id: 'batch-future', start: '2026-02-15' }
          ],
          '2026-02-14'
        ),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });

    const [, bundle] = vi.mocked(mockAxios.post).mock.calls[0] as [
      string,
      Bundle
    ];
    expect(bundle.entry).toHaveLength(4);
    expect(
      bundle.entry?.some(entry =>
        entry.request?.url?.includes(batchTag('batch-future'))
      )
    ).toBe(false);
    expect(result.current.batches.has('batch-future')).toBe(false);
  });

  it('reports null for a failed entry and keeps zero for a zero total', async () => {
    mockAxios.post.mockResolvedValue({
      data: {
        resourceType: 'Bundle',
        type: 'batch-response',
        entry: [
          { response: { status: '400' } },
          { response: { status: '200' }, resource: { total: 0 } },
          { response: { status: '200' }, resource: { total: 0 } },
          { response: { status: '200' }, resource: { total: 0 } },
          { response: { status: '200' }, resource: { total: 5 } },
          { response: { status: '400' } }
        ]
      }
    });

    const { result } = renderHook(
      () =>
        useManageStudyCounts(
          'study-1',
          [
            { id: 'batch-1', start: '2026-01-01' },
            { id: 'batch-2', start: '2026-02-01' }
          ],
          '2026-02-14'
        ),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });

    expect(result.current.participants).toBeNull();
    expect(result.current.responses).toBe(0);
    expect(result.current.batches.get('batch-1')).toEqual({
      responses: 0,
      completions: 0
    });
    expect(result.current.batches.get('batch-2')).toBeNull();
  });
});
