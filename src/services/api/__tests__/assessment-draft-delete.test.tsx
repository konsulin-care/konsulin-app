import { dbDelete, STORES } from '@/lib/indexeddb';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { AxiosInstance } from 'axios';
import type { QuestionnaireResponse } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAPI } from '../../api';
import { useSubmitQuestionnaire } from '../assessment';

vi.mock('../../api', () => ({ getAPI: vi.fn() }));

vi.mock('../../anonymous-session', () => ({
  ensureAnonymousSession: vi.fn(),
  buildAnonymousIdentifier: vi.fn()
}));

vi.mock('@/lib/indexeddb', () => ({
  STORES: { assessmentDrafts: 'assessment_drafts' },
  dbDelete: vi.fn(() => Promise.resolve())
}));

vi.mock('@/utils/redirect-intent', () => ({
  markGuestSubmission: vi.fn()
}));

import { ensureAnonymousSession } from '../../anonymous-session';

const MOCK_QR: QuestionnaireResponse = {
  resourceType: 'QuestionnaireResponse',
  id: 'QR-1',
  questionnaire: 'Questionnaire/phq2',
  status: 'completed',
  item: []
};

/** Query client wrapper used by both submission hooks under test. */
function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

/**
 * Mock the HTTP client so submissions resolve without hitting the network.
 *
 * @returns The mocked Axios instance.
 */
function mockApi() {
  const api = {
    post: vi.fn().mockResolvedValue({ data: MOCK_QR }),
    put: vi.fn().mockResolvedValue({ data: MOCK_QR })
  };
  vi.mocked(getAPI).mockResolvedValue(api as unknown as AxiosInstance);
  return api;
}

beforeEach(() => {
  vi.clearAllMocks();
  mockApi();
  vi.mocked(ensureAnonymousSession).mockResolvedValue('guest-1');
});

describe('assessment draft deletion after submit', () => {
  it('deletes the draft under the draft owner id after an authenticated submit', async () => {
    const { result } = renderHook(
      () => useSubmitQuestionnaire('phq2', true, undefined, 'p1'),
      { wrapper: createWrapper() }
    );

    await act(async () => {
      await result.current.mutateAsync(MOCK_QR);
    });

    expect(dbDelete).toHaveBeenCalledWith(STORES.assessmentDrafts, [
      'p1',
      'phq2'
    ]);
  });

  it('does not delete the assessment draft after a guest submit', async () => {
    const { result } = renderHook(() => useSubmitQuestionnaire('phq2', false), {
      wrapper: createWrapper()
    });

    await act(async () => {
      await result.current.mutateAsync(MOCK_QR);
    });

    expect(dbDelete).not.toHaveBeenCalled();
  });
});
