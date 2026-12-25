import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/api-request', () => ({
  apiRequest: vi.fn(),
  apiRequestWithStatus: vi.fn()
}));

import { apiRequest, apiRequestWithStatus } from '@/services/api-request';
import {
  HOOK_POLL_INTERVAL_MS,
  HOOK_POLL_TIMEOUT_MS,
  invokeHook
} from '@/services/hook';

describe('invokeHook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('posts to the generic hook path and returns envelope data on 200', async () => {
    vi.mocked(apiRequestWithStatus).mockResolvedValue({
      status: 200,
      data: {
        success: true,
        message: 'ok',
        data: [{ chatwoot_id: 12, phoneNumber: '+628123' }]
      }
    });

    const result = await invokeHook<Array<{ chatwoot_id?: number }>>(
      'automation',
      'modify-profile',
      { body: { name: 'Jane Doe' } }
    );

    expect(apiRequestWithStatus).toHaveBeenCalledWith(
      'POST',
      '/api/v1/hook/automation/modify-profile',
      { body: { name: 'Jane Doe' } }
    );
    expect(result).toEqual([{ chatwoot_id: 12, phoneNumber: '+628123' }]);
  });

  it('polls a 202 requestId until the status is completed', async () => {
    vi.useFakeTimers();
    vi.mocked(apiRequestWithStatus).mockResolvedValue({
      status: 202,
      data: { success: true, message: 'queued', data: { requestId: 'req-1' } }
    });
    vi.mocked(apiRequest)
      .mockResolvedValueOnce({
        success: true,
        data: { status: 'active', result: '' }
      })
      .mockResolvedValueOnce({
        success: true,
        data: { status: 'completed', result: [{ avatar_url: 'https://x' }] }
      });

    const promise = invokeHook('automation', 'update-avatar');
    await vi.advanceTimersByTimeAsync(HOOK_POLL_INTERVAL_MS);
    const result = await promise;

    expect(apiRequest).toHaveBeenNthCalledWith(
      1,
      'GET',
      '/api/v1/hook/requests/req-1'
    );
    expect(apiRequest).toHaveBeenNthCalledWith(
      2,
      'GET',
      '/api/v1/hook/requests/req-1'
    );
    expect(result).toEqual([{ avatar_url: 'https://x' }]);
  });

  it('parses a completed JSON string result into an array', async () => {
    vi.mocked(apiRequestWithStatus).mockResolvedValue({
      status: 202,
      data: { success: true, message: 'queued', data: { requestId: 'req-2' } }
    });
    vi.mocked(apiRequest).mockResolvedValue({
      success: true,
      data: {
        status: 'completed',
        result: '[{"chatwoot_id":12,"phoneNumber":"+628123"}]'
      }
    });

    const result = await invokeHook<Array<{ chatwoot_id: number }>>(
      'automation',
      'modify-profile'
    );

    expect(result).toEqual([{ chatwoot_id: 12, phoneNumber: '+628123' }]);
  });

  it('rejects when a polled request status is failed', async () => {
    vi.mocked(apiRequestWithStatus).mockResolvedValue({
      status: 202,
      data: { success: true, message: 'queued', data: { requestId: 'req-3' } }
    });
    vi.mocked(apiRequest).mockResolvedValue({
      success: true,
      data: { status: 'failed', result: 'provider boom' }
    });

    await expect(invokeHook('automation', 'modify-profile')).rejects.toThrow(
      'Hook request req-3 failed'
    );
  });

  it('rejects after the polling timeout while status stays active', async () => {
    vi.useFakeTimers();
    vi.mocked(apiRequestWithStatus).mockResolvedValue({
      status: 202,
      data: { success: true, message: 'queued', data: { requestId: 'req-4' } }
    });
    vi.mocked(apiRequest).mockResolvedValue({
      success: true,
      data: { status: 'active', result: '' }
    });

    const outcome = invokeHook('automation', 'modify-profile').then(
      () => 'resolved',
      (error: Error) => error.message
    );
    await vi.advanceTimersByTimeAsync(
      HOOK_POLL_TIMEOUT_MS + HOOK_POLL_INTERVAL_MS
    );
    const settled = await Promise.race([outcome, Promise.resolve('pending')]);

    expect(settled).toContain('timed out');
  });
});
