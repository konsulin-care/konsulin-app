import type { AxiosInstance } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ANON_SESSION_EXPIRY_KEY,
  buildAnonymousIdentifier,
  decodeJwtPayload,
  ensureAnonymousSession,
  readAnonymousSessionExpiry
} from '@/services/anonymous-session';

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

import { getAPI } from '@/services/api';

const mockApi = {
  post: vi.fn()
};

/** Builds an unsigned JWT token whose payload is the provided object. */
const makeToken = (payload: Record<string, unknown>): string => {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload));
  return `${header}.${body}.signature`;
};

describe('decodeJwtPayload', () => {
  it('decodes a valid JWT payload', () => {
    // Header: {"alg":"HS256","typ":"JWT"}
    // Payload: {"guest_id":"abc123"}
    const token =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
      'eyJndWVzdF9pZCI6ImFiYzEyMyJ9.' +
      'signature';
    const result = decodeJwtPayload(token);
    expect(result).toEqual({ guest_id: 'abc123' });
  });

  it('returns null for invalid token', () => {
    expect(decodeJwtPayload('')).toBeNull();
    expect(decodeJwtPayload('not.a.jwt')).toBeNull();
  });

  it('returns null for token with only one part', () => {
    expect(decodeJwtPayload('abc')).toBeNull();
  });
});

describe('buildAnonymousIdentifier', () => {
  it('builds a FHIR Identifier with the correct system and value', () => {
    const result = buildAnonymousIdentifier('guest-123');
    expect(result.system).toBe('https://login.konsulin.care/guestid');
    expect(result.value).toBe('guest-123');
  });
});

describe('ensureAnonymousSession', () => {
  beforeEach(() => {
    vi.mocked(getAPI).mockResolvedValue(mockApi as unknown as AxiosInstance);
    mockApi.post.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls the API without force param by default (no argument)', async () => {
    const token =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
      'eyJndWVzdF9pZCI6ImFiYzEyMyJ9.' +
      'signature';
    mockApi.post.mockResolvedValue({
      data: {
        data: {
          token,
          guest_id: 'abc123'
        }
      }
    });

    const result = await ensureAnonymousSession();

    expect(mockApi.post).toHaveBeenCalledTimes(1);
    const callArgs = mockApi.post.mock.calls[0];
    expect(callArgs[0]).toBe('/api/v1/auth/anonymous-session');
    expect(callArgs[1]).toBeUndefined();
    expect(callArgs[2]).toBeUndefined();
    expect(result).toBe('abc123');
  });

  it('calls the API with force param when passed true', async () => {
    const token =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
      'eyJndWVzdF9pZCI6ImFiYzEyMyJ9.' +
      'signature';
    mockApi.post.mockResolvedValue({
      data: {
        data: {
          token,
          guest_id: 'abc123'
        }
      }
    });

    const result = await ensureAnonymousSession(true);

    expect(mockApi.post).toHaveBeenCalledWith(
      '/api/v1/auth/anonymous-session',
      undefined,
      { params: { force_new: 'true' } }
    );
    expect(result).toBe('abc123');
  });

  it('falls back to guest_id from response body when token has no guest_id claim', async () => {
    const token =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
      'eyJzdWIiOiJ0ZXN0In0.' +
      'signature';
    mockApi.post.mockResolvedValue({
      data: {
        data: {
          token,
          guest_id: 'fallback-guest'
        }
      }
    });

    const result = await ensureAnonymousSession();
    expect(result).toBe('fallback-guest');
  });

  it('throws when no guest_id can be resolved', async () => {
    const token =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
      'eyJzdWIiOiJ0ZXN0In0.' +
      'signature';
    mockApi.post.mockResolvedValue({
      data: {
        data: {
          token,
          guest_id: ''
        }
      }
    });

    await expect(ensureAnonymousSession()).rejects.toThrow(
      'Failed to resolve guest_id'
    );
  });

  it('stores the guest id and exp times 1000 in localStorage', async () => {
    const token = makeToken({ guest_id: 'exp-guest', exp: 1700000000 });
    mockApi.post.mockResolvedValue({
      data: { data: { token, guest_id: 'exp-guest' } }
    });

    await ensureAnonymousSession();

    expect(localStorage.getItem(ANON_SESSION_EXPIRY_KEY)).toBe(
      JSON.stringify({ guestId: 'exp-guest', expiresAt: 1700000000000 })
    );
    expect(readAnonymousSessionExpiry()).toBe(1700000000000);
  });
});

describe('readAnonymousSessionExpiry', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('returns the stored expiresAt when it is a finite number', () => {
    localStorage.setItem(
      ANON_SESSION_EXPIRY_KEY,
      JSON.stringify({ guestId: 'g', expiresAt: 1234 })
    );
    expect(readAnonymousSessionExpiry()).toBe(1234);
  });

  it('returns null when the entry is missing', () => {
    localStorage.removeItem(ANON_SESSION_EXPIRY_KEY);
    expect(readAnonymousSessionExpiry()).toBeNull();
  });

  it('returns null when the entry is malformed', () => {
    localStorage.setItem(ANON_SESSION_EXPIRY_KEY, 'not-json');
    expect(readAnonymousSessionExpiry()).toBeNull();
    localStorage.setItem(
      ANON_SESSION_EXPIRY_KEY,
      JSON.stringify({ expiresAt: 'nope' })
    );
    expect(readAnonymousSessionExpiry()).toBeNull();
  });
});
