import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as researchCounts from '../research-counts';
import {
  COMPLETION_COUNT_FLOOR,
  useBatchCompletions,
  useBatchCounts,
  useBatchParticipantCount,
  usePerQuestionnaireCounts,
  useResponseTrend,
  useStudyParticipantCount,
  withKAnonymityFloor
} from '../research-counts';

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

import { getAPI } from '@/services/api';

const mockAxios = { get: vi.fn() };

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
      .find({ queryKey: ['per-questionnaire-counts', ['phq2']] });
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
      '/fhir/ResearchSubject?study=ResearchStudy/study-1&_summary=count'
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
      .find({ queryKey: ['study-participant-count', 'study-1'] });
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

describe('useBatchParticipantCount', () => {
  const batch = {
    id: 'batch-1',
    start: '2026-01-01',
    end: '2026-01-31',
    questionnaireIds: ['phq2', 'soap']
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('issues one count request per batch questionnaire with status and window', async () => {
    mockAxios.get.mockResolvedValue({ data: { total: 3 } });

    const { result } = renderHook(() => useBatchParticipantCount(batch), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current.data).toBe(3);
    });

    const suffix =
      '&status=completed&authored=ge2026-01-01&authored=le2026-01-31';
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_summary=count&questionnaire=${CANONICAL}/phq2${suffix}`
    );
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_summary=count&questionnaire=${CANONICAL}/soap${suffix}`
    );
    expect(mockAxios.get).toHaveBeenCalledTimes(2);
  });

  it('returns the highest total across the batch questionnaires', async () => {
    mockAxios.get
      .mockResolvedValueOnce({ data: { total: 2 } })
      .mockResolvedValueOnce({ data: { total: 9 } });

    const { result } = renderHook(() => useBatchParticipantCount(batch), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current.data).toBe(9);
    });
  });

  it('does not query when the batch is null', () => {
    const { result } = renderHook(() => useBatchParticipantCount(null), {
      wrapper: makeWrapper(makeQueryClient())
    });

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
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it("issues OR'd study tag queries bounded by authored dates", async () => {
    mockAxios.get.mockImplementation((url: string) =>
      Promise.resolve({ data: { total: url.includes('lt') ? 5 : 9 } })
    );

    const { result } = renderHook(
      () => useResponseTrend(['study-1', 'study-2'], '2026-02-14'),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current).toEqual({ thisWeek: 9, lastWeek: 5 });
    });

    const tags = [studyTag('study-1'), studyTag('study-2')].join(',');
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2026-02-08&_summary=count`
    );
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_tag=${tags}&status=completed&authored=ge2026-02-01&authored=lt2026-02-08&_summary=count`
    );
  });

  it('does not query when the study list is empty', () => {
    const { result } = renderHook(() => useResponseTrend([], '2026-02-14'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    expect(result.current).toEqual({ thisWeek: 0, lastWeek: 0 });
    expect(mockAxios.get).not.toHaveBeenCalled();
  });
});

describe('useBatchCompletions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('returns one milestone total per batch in input order', async () => {
    mockAxios.get.mockImplementation((url: string) =>
      Promise.resolve({
        data: { total: url.includes(batchTag('batch-1')) ? 3 : 8 }
      })
    );

    const { result } = renderHook(
      () => useBatchCompletions(['batch-1', 'batch-2']),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current).toEqual([3, 8]);
    });

    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_tag=${batchTag('batch-1')}&_tag=${milestoneTag}&status=completed&_summary=count`
    );
    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/QuestionnaireResponse?_tag=${batchTag('batch-2')}&_tag=${milestoneTag}&status=completed&_summary=count`
    );
  });
});
