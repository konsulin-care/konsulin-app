import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/navigation', () => ({
  useRouter: vi.fn().mockReturnValue({ push: vi.fn(), replace: vi.fn() })
}));

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

vi.mock('@/services/anonymous-session', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/services/anonymous-session')>();
  return { ...actual, ensureAnonymousSession: vi.fn() };
});

vi.mock('@/services/auth', () => ({
  getAuthCookieSession: vi.fn(),
  fetchCSRFToken: vi.fn()
}));

vi.mock('@/utils/redirect-intent', () => ({
  getIntent: vi.fn(),
  getRedirectIntent: vi.fn(),
  clearIntent: vi.fn(),
  clearRedirectIntent: vi.fn(),
  hasPendingAssessmentClaimIntent: vi.fn(() => false),
  hasRecentGuestSubmission: vi.fn(() => false),
  clearGuestSubmission: vi.fn()
}));

vi.mock('@/lib/indexeddb', () => ({
  STORES: { assessmentDrafts: 'assessment_drafts' },
  dbGetAll: vi.fn(),
  dbDelete: vi.fn()
}));

vi.mock('react-toastify', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn()
  }
}));

import type { IStateAuth } from '@/context/auth/authTypes';
import { dbGetAll } from '@/lib/indexeddb';
import { getAPI } from '@/services/api';
import { getAuthCookieSession } from '@/services/auth';
import { clearIntent, getIntent } from '@/utils/redirect-intent';
import type { AxiosInstance } from 'axios';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import { useRedirectIntent } from '../useRedirectIntent';

function TestHarness({
  isLoading,
  authState
}: {
  isLoading: boolean;
  authState: Record<string, unknown>;
}) {
  useRedirectIntent({
    isLoading,
    authState: authState as unknown as IStateAuth
  });
  return null;
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: false } }
});

function renderHarness(authState: Record<string, unknown>) {
  return render(
    <QueryClientProvider client={queryClient}>
      <TestHarness isLoading={false} authState={authState} />
    </QueryClientProvider>
  );
}

describe('useRedirectIntent research invalidation', () => {
  const mockPush = vi.fn();
  const mockPatch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockPatch.mockReset();
    mockPatch.mockResolvedValue({ data: {} });

    vi.mocked(useRouter).mockReturnValue({
      push: mockPush,
      replace: vi.fn()
    } as never);

    vi.mocked(getIntent).mockReturnValue(null);
    vi.mocked(getAPI).mockResolvedValue({
      patch: mockPatch
    } as unknown as AxiosInstance);
    vi.mocked(dbGetAll).mockResolvedValue([]);
    vi.mocked(getAuthCookieSession).mockResolvedValue({
      authenticated: true,
      role_name: 'Patient',
      roles: ['Patient']
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('invalidates research queries after a successful anonymous claim', async () => {
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    vi.mocked(getIntent).mockReturnValue({
      kind: 'assessmentResult',
      payload: { path: '/record', qrId: 'qr-1' },
      createdAt: Date.now()
    });

    renderHarness({ isAuthenticated: true });

    await vi.waitFor(() => {
      expect(mockPatch).toHaveBeenCalled();
    });
    await vi.waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['research'] });
    });
    expect(clearIntent).toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('/record');
    expect(toast.success).toHaveBeenCalledWith(
      'Your assessment result is now linked to your account.'
    );
  });

  it('toasts the role switch failure copy and keeps the intent', async () => {
    vi.mocked(getAuthCookieSession).mockResolvedValue({
      authenticated: true,
      role_name: 'Practitioner',
      roles: ['Patient', 'Practitioner']
    });
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 500 }))
    );
    vi.mocked(getIntent).mockReturnValue({
      kind: 'assessmentResult',
      payload: { path: '/record', qrId: 'qr-1' },
      createdAt: Date.now()
    });

    renderHarness({ isAuthenticated: true });

    await vi.waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Unable to switch to your patient account. Please try again.'
      );
    });
    expect(clearIntent).not.toHaveBeenCalled();
  });

  it('toasts the claim failure copy and clears the intent', async () => {
    mockPatch.mockRejectedValue(new Error('claim failed: 500'));
    vi.mocked(getIntent).mockReturnValue({
      kind: 'assessmentResult',
      payload: { path: '/record', qrId: 'qr-1' },
      createdAt: Date.now()
    });

    renderHarness({ isAuthenticated: true });

    await vi.waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        'Failed to link your assessment result. Please try again.'
      );
    });
    expect(clearIntent).toHaveBeenCalled();
  });
});
