import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { shouldRetry } = vi.hoisted(() => ({ shouldRetry: vi.fn() }));
const { acquireMock, pauseMock } = vi.hoisted(() => ({
  acquireMock: vi.fn(),
  pauseMock: vi.fn()
}));

vi.mock('@/lib/request-limiter', () => ({
  requestLimiter: { acquire: acquireMock, pause: pauseMock }
}));

vi.mock('@/lib/api-retry', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/api-retry')>();
  return {
    ...actual,
    getRetryDelayMs: vi.fn(() => 0),
    shouldRetryRequest: () => shouldRetry()
  };
});

vi.mock('@/lib/connectivity', () => ({
  reportRequestOutcome: vi.fn()
}));

vi.mock('@/lib/indexeddb', () => ({
  clearUserData: vi.fn().mockResolvedValue(undefined)
}));

vi.mock('react-toastify', () => ({
  toast: { error: vi.fn() }
}));

import { getAPI } from '../api';

/** Axios-ish rejection payload with the expired-token shape api.tsx reads. */
function expiredTokenError() {
  return {
    config: { url: '/api/v1/auth/me' },
    message: 'Request failed with status code 401',
    response: {
      status: 401,
      data: { dev_message: 'invalid or expired token: Token is expired' }
    }
  };
}

describe('api response interceptor — expired token redirect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shouldRetry.mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hard-navigates to / when an auth endpoint returns an expired token', async () => {
    vi.useFakeTimers();
    const replaceMock = vi.fn();
    Object.defineProperty(window, 'location', {
      value: { replace: replaceMock },
      writable: true,
      configurable: true
    });

    // GIVEN: an auth API request that fails with an expired-token 401
    const api = await getAPI({ proxy: true });
    const pending = api.request({
      url: '/api/v1/auth/me',
      adapter: async () => {
        throw expiredTokenError();
      }
    });
    await expect(pending).rejects.toBeInstanceOf(Error);

    // WHEN: the deferred redirect delay elapses
    vi.advanceTimersByTime(1000);

    // THEN: the page hard-navigates to the home route
    expect(replaceMock).toHaveBeenCalledWith('/');
  });
});

describe('api request interceptor — request limiter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shouldRetry.mockReturnValue(false);
  });

  it('waits for a limiter slot before dispatching', async () => {
    const release = vi.fn();
    let resolveAcquire: (fn: () => void) => void = () => undefined;
    acquireMock.mockReturnValue(
      new Promise<() => void>(resolve => {
        resolveAcquire = resolve;
      })
    );

    const api = await getAPI({ proxy: true });
    let dispatched = 0;
    const pending = api.request({
      url: '/fhir/Patient',
      adapter: config => {
        dispatched += 1;
        return Promise.resolve({
          data: {},
          status: 200,
          statusText: 'OK',
          headers: {},
          config
        });
      }
    });

    await Promise.resolve();
    expect(dispatched).toBe(0);

    resolveAcquire(release);
    await pending;

    expect(dispatched).toBe(1);
    expect(release).toHaveBeenCalledTimes(1);
  });

  it('releases the slot on failure, including a retried GET', async () => {
    const release = vi.fn();
    acquireMock.mockImplementation(() => Promise.resolve(release));
    shouldRetry.mockReturnValueOnce(true).mockReturnValue(false);

    const api = await getAPI({ proxy: true });
    let adapterCalls = 0;
    const pending = api.request({
      method: 'GET',
      url: '/fhir/Patient',
      adapter: config => {
        adapterCalls += 1;
        // Custom adapters bypass validateStatus, so reject with an axios-shaped error.
        return Promise.reject(
          Object.assign(new Error('server error'), {
            config,
            response: {
              status: 500,
              statusText: 'Server Error',
              headers: {},
              data: {}
            }
          })
        );
      }
    });

    await expect(pending).rejects.toBeInstanceOf(Error);

    // One acquire/release pair for the original attempt, one for the retry.
    expect(adapterCalls).toBe(2);
    expect(acquireMock).toHaveBeenCalledTimes(2);
    expect(release).toHaveBeenCalledTimes(2);
  });
});

describe('api request interceptor — background priority', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shouldRetry.mockReturnValue(false);
  });

  it('acquires background priority for a _summary=count request', async () => {
    const release = vi.fn();
    acquireMock.mockImplementation(() => Promise.resolve(release));

    const api = await getAPI({ proxy: true });
    await api.request({
      method: 'GET',
      url: '/fhir/QuestionnaireResponse?_tag=x&_summary=count',
      adapter: config =>
        Promise.resolve({
          data: {},
          status: 200,
          statusText: 'OK',
          headers: {},
          config
        })
    });

    expect(acquireMock).toHaveBeenCalledWith('background');
  });

  it('acquires interactive priority for any other request', async () => {
    const release = vi.fn();
    acquireMock.mockImplementation(() => Promise.resolve(release));

    const api = await getAPI({ proxy: true });
    await api.request({
      method: 'GET',
      url: '/fhir/Patient',
      adapter: config =>
        Promise.resolve({
          data: {},
          status: 200,
          statusText: 'OK',
          headers: {},
          config
        })
    });

    expect(acquireMock).toHaveBeenCalledWith('interactive');
  });

  it('lets an explicit background priority override the URL heuristic', async () => {
    const release = vi.fn();
    acquireMock.mockImplementation(() => Promise.resolve(release));

    const api = await getAPI({ proxy: true });
    await api.request({
      method: 'POST',
      url: '/fhir',
      data: { resourceType: 'Bundle', type: 'batch' },
      priority: 'background',
      adapter: config =>
        Promise.resolve({
          data: {},
          status: 200,
          statusText: 'OK',
          headers: {},
          config
        })
    });

    expect(acquireMock).toHaveBeenCalledWith('background');
  });

  it('lets an explicit interactive priority override the count heuristic', async () => {
    const release = vi.fn();
    acquireMock.mockImplementation(() => Promise.resolve(release));

    const api = await getAPI({ proxy: true });
    await api.request({
      method: 'GET',
      url: '/fhir/QuestionnaireResponse?_tag=x&_summary=count',
      priority: 'interactive',
      adapter: config =>
        Promise.resolve({
          data: {},
          status: 200,
          statusText: 'OK',
          headers: {},
          config
        })
    });

    expect(acquireMock).toHaveBeenCalledWith('interactive');
  });
});

describe('api response interceptor — rate limit cooldown', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    shouldRetry.mockReturnValue(false);
  });

  it('pauses the limiter for the Retry-After window on a 429', async () => {
    const release = vi.fn();
    acquireMock.mockImplementation(() => Promise.resolve(release));

    const api = await getAPI({ proxy: true });
    const pending = api.request({
      method: 'GET',
      url: '/fhir/QuestionnaireResponse?_summary=count',
      adapter: config =>
        Promise.reject(
          Object.assign(new Error('too many requests'), {
            config,
            response: {
              status: 429,
              statusText: 'Too Many Requests',
              headers: { 'retry-after': '1' },
              data: {}
            }
          })
        )
    });

    await expect(pending).rejects.toBeInstanceOf(Error);

    expect(pauseMock).toHaveBeenCalledWith(1000);
  });

  it('pauses for the default window when the 429 carries no Retry-After', async () => {
    const release = vi.fn();
    acquireMock.mockImplementation(() => Promise.resolve(release));

    const api = await getAPI({ proxy: true });
    const pending = api.request({
      method: 'GET',
      url: '/fhir/Patient',
      adapter: config =>
        Promise.reject(
          Object.assign(new Error('too many requests'), {
            config,
            response: {
              status: 429,
              statusText: 'Too Many Requests',
              headers: {},
              data: {}
            }
          })
        )
    });

    await expect(pending).rejects.toBeInstanceOf(Error);

    expect(pauseMock).toHaveBeenCalledWith(1000);
  });
});
