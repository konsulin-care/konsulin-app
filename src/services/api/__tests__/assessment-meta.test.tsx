import { enqueueSubmission } from '@/lib/submission-queue';
import { getAPI } from '@/services/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { QuestionnaireResponse } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useSubmitQuestionnaire,
  useUpdateSubmitQuestionnaire
} from '../assessment';

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

vi.mock('@/lib/indexeddb', () => ({
  STORES: { assessmentDrafts: 'assessmentDrafts' },
  dbDelete: vi.fn().mockResolvedValue(undefined as never)
}));

vi.mock('@/lib/submission-queue', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/submission-queue')>();
  return { ...actual, enqueueSubmission: vi.fn() };
});

const mockAxios = {
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn()
};

const RESEARCH_META = {
  tag: [
    {
      system: 'https://konsulin.care/fhir/CodeSystem/research',
      code: 'DIQPJ64J7QNR5PDD'
    }
  ]
};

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

function makeResponse(): QuestionnaireResponse {
  return {
    resourceType: 'QuestionnaireResponse',
    status: 'completed',
    item: [],
    meta: RESEARCH_META
  };
}

describe('useSubmitQuestionnaire meta persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('posts the input meta.tag codings to /fhir/QuestionnaireResponse', async () => {
    mockAxios.post.mockResolvedValue({ data: { id: 'qr-new' } });

    const { result } = renderHook(() => useSubmitQuestionnaire('phq2', true), {
      wrapper: makeWrapper(makeQueryClient())
    });

    result.current.mutate(makeResponse());

    await waitFor(() => {
      expect(mockAxios.post).toHaveBeenCalledWith(
        '/fhir/QuestionnaireResponse',
        expect.objectContaining({ meta: RESEARCH_META })
      );
    });
  });

  it('enqueues the offline payload with the input meta.tag codings on a network error', async () => {
    mockAxios.post.mockRejectedValue({ code: 'ERR_NETWORK' });
    vi.mocked(enqueueSubmission).mockResolvedValue({
      id: 'q1',
      ownerId: '',
      kind: 'questionnaire-response',
      payload: {},
      createdAt: 1,
      attempts: 0
    });

    const { result } = renderHook(() => useSubmitQuestionnaire('phq2', true), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await act(async () => {
      await result.current.mutateAsync(makeResponse());
    });

    expect(enqueueSubmission).toHaveBeenCalledTimes(1);
    const [, payload] = vi.mocked(enqueueSubmission).mock.calls[0];
    expect(payload).toMatchObject({ meta: RESEARCH_META });
  });
});

describe('useUpdateSubmitQuestionnaire meta persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('puts the input meta.tag codings to the QuestionnaireResponse', async () => {
    mockAxios.put.mockResolvedValue({ data: { id: 'qr-9' } });

    const { result } = renderHook(
      () => useUpdateSubmitQuestionnaire('phq2', true),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    result.current.mutate({ ...makeResponse(), id: 'qr-9' });

    await waitFor(() => {
      expect(mockAxios.put).toHaveBeenCalledWith(
        '/fhir/QuestionnaireResponse/qr-9',
        expect.objectContaining({ meta: RESEARCH_META })
      );
    });
  });
});

describe('meta omission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('omits meta from the post payload when the input response has none', async () => {
    mockAxios.post.mockResolvedValue({ data: { id: 'qr-new' } });

    const { result } = renderHook(() => useSubmitQuestionnaire('phq2', true), {
      wrapper: makeWrapper(makeQueryClient())
    });

    result.current.mutate({
      resourceType: 'QuestionnaireResponse',
      status: 'completed',
      item: []
    });

    await waitFor(() => {
      expect(mockAxios.post).toHaveBeenCalled();
    });

    const [, payload] = mockAxios.post.mock.calls[0];
    expect(payload).not.toHaveProperty('meta');
  });
});
