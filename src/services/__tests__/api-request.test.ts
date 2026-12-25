import { getAPI, type ApiClient } from '@/services/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiRequest,
  apiRequestWithStatus,
  type HttpMethod
} from '../api-request';

vi.mock('@/services/api', () => ({ getAPI: vi.fn() }));

const mockedGetAPI = vi.mocked(getAPI);

/** Creates a fake Axios client whose verb methods resolve the given data. */
function createClient(data: unknown = { ok: true }) {
  return {
    get: vi.fn().mockResolvedValue({ data }),
    post: vi.fn().mockResolvedValue({ data }),
    put: vi.fn().mockResolvedValue({ data }),
    patch: vi.fn().mockResolvedValue({ data }),
    delete: vi.fn().mockResolvedValue({ data })
  };
}

type FakeClient = ReturnType<typeof createClient>;

describe('apiRequest', () => {
  let client: FakeClient;

  beforeEach(() => {
    vi.clearAllMocks();
    client = createClient({ id: 'abc' });
    mockedGetAPI.mockResolvedValue(client as unknown as ApiClient);
  });

  it('dispatches GET and DELETE without a config argument when none is set', async () => {
    await expect(
      apiRequest('GET', '/items', { client: client as unknown as ApiClient })
    ).resolves.toEqual({ id: 'abc' });
    expect(client.get).toHaveBeenCalledTimes(1);
    expect(client.get.mock.calls[0]).toEqual(['/items']);

    await expect(
      apiRequest('DELETE', '/items/1', {
        client: client as unknown as ApiClient
      })
    ).resolves.toEqual({ id: 'abc' });
    expect(client.delete.mock.calls[0]).toEqual(['/items/1']);
  });

  it('dispatches POST, PUT and PATCH with only the path and body when no config is set', async () => {
    const body = { name: 'test' };
    for (const method of ['POST', 'PUT', 'PATCH'] as HttpMethod[]) {
      await apiRequest(method, '/items', {
        body,
        client: client as unknown as ApiClient
      });
    }
    expect(client.post.mock.calls[0]).toEqual(['/items', body]);
    expect(client.put.mock.calls[0]).toEqual(['/items', body]);
    expect(client.patch.mock.calls[0]).toEqual(['/items', body]);
  });

  it('keeps an explicit null body', async () => {
    await apiRequest('POST', '/items', {
      body: null,
      client: client as unknown as ApiClient
    });
    expect(client.post.mock.calls[0]).toEqual(['/items', null]);
  });

  it('passes only defined config keys', async () => {
    const params = { page: 2 };
    const headers = { 'X-Test': 'yes' };
    const controller = new AbortController();
    await apiRequest('GET', '/items', {
      params,
      headers,
      priority: 'background',
      signal: controller.signal,
      client: client as unknown as ApiClient
    });
    expect(client.get.mock.calls[0]).toEqual([
      '/items',
      {
        params,
        headers,
        priority: 'background',
        signal: controller.signal
      }
    ]);
  });

  it('passes body and config for body-bearing verbs', async () => {
    const body = { name: 'test' };
    const params = { dryRun: true };
    await apiRequest('PUT', '/items/1', {
      body,
      params,
      client: client as unknown as ApiClient
    });
    expect(client.put.mock.calls[0]).toEqual(['/items/1', body, { params }]);
  });

  it('passes undefined body followed by config when only config is set', async () => {
    const params = { force: true };
    await apiRequest('PATCH', '/items/1', {
      params,
      client: client as unknown as ApiClient
    });
    expect(client.patch.mock.calls[0]).toEqual([
      '/items/1',
      undefined,
      { params }
    ]);
  });

  it('uses options.client and does not call getAPI when a client is given', async () => {
    await apiRequest('GET', '/items', {
      client: client as unknown as ApiClient
    });
    expect(mockedGetAPI).not.toHaveBeenCalled();
    expect(client.get).toHaveBeenCalledTimes(1);
  });

  it('calls getAPI only when no client is passed', async () => {
    await apiRequest('GET', '/items');
    expect(mockedGetAPI).toHaveBeenCalledTimes(1);
    expect(client.get.mock.calls[0]).toEqual(['/items']);
  });

  it('rejects with the same error object the client method rejects with', async () => {
    const error = new Error('boom');
    client.get.mockRejectedValue(error);
    await expect(
      apiRequest('GET', '/items', { client: client as unknown as ApiClient })
    ).rejects.toBe(error);
  });

  it('resolves status and body through apiRequestWithStatus', async () => {
    const post = vi
      .fn()
      .mockResolvedValue({ status: 202, data: { requestId: 'sr-1' } });
    const customClient = { post } as unknown as ApiClient;

    const result = await apiRequestWithStatus(
      'POST',
      '/api/v1/hook/automation/modify-profile',
      { body: { name: 'Jane' }, client: customClient }
    );

    expect(result).toEqual({ status: 202, data: { requestId: 'sr-1' } });
    expect(post).toHaveBeenCalledWith(
      '/api/v1/hook/automation/modify-profile',
      { name: 'Jane' }
    );
  });

  it('propagates the client rejection through apiRequestWithStatus', async () => {
    const error = new Error('status boom');
    client.get.mockRejectedValue(error);

    await expect(
      apiRequestWithStatus('GET', '/items', {
        client: client as unknown as ApiClient
      })
    ).rejects.toBe(error);
  });
});
