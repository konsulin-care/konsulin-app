import { renderHook } from '@testing-library/react';
import type { Patient } from 'fhir/r4';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/profile', async () =>
  (await import('./profile-hook-mocks')).profileServiceMockFactory()
);

vi.mock('@/context/auth/authContext', async () =>
  (await import('./profile-hook-mocks')).authContextMockFactory()
);

vi.mock('supertokens-auth-react/recipe/session', async () =>
  (await import('./profile-hook-mocks')).sessionMockFactory()
);

vi.mock('supertokens-web-js/recipe/userroles', async () =>
  (await import('./profile-hook-mocks')).userRolesMockFactory()
);

vi.mock('@/lib/indexeddb', async () =>
  (await import('./profile-hook-mocks')).indexeddbMockFactory()
);

vi.mock('@/utils/profileCompleteness', async () =>
  (await import('./profile-hook-mocks')).profileCompletenessMockFactory()
);

import { useAuth } from '@/context/auth/authContext';
import type { IActionLogin, IStateUserInfo } from '@/context/auth/authTypes';
import { dbSet, STORES } from '@/lib/indexeddb';
import { modifyProfile } from '@/services/profile';
import type { RoleProfile } from '@/services/role-profiles';
import { getClaimValue } from 'supertokens-auth-react/recipe/session';
import { useIdentitySync } from '../useIdentitySync';

const originalFetch = globalThis.fetch;

const patientFixture: Patient = {
  resourceType: 'Patient',
  id: 'pat-1',
  active: true,
  name: [{ use: 'official', given: ['Jane'], family: 'Doe' }],
  telecom: [
    { system: 'email', value: 'jane@konsulin.care' },
    { system: 'phone', value: '+628123' }
  ],
  photo: [{ url: 'https://cdn.example/avatar.png' }]
};

describe('useIdentitySync', () => {
  const mockDispatch = vi.fn();

  function setupAuth(userInfo: Partial<IStateUserInfo> = {}) {
    vi.mocked(useAuth).mockReturnValue({
      isLoading: false,
      dispatch: mockDispatch,
      refreshProfiles: vi.fn(),
      state: {
        isAuthenticated: true,
        userInfo: {
          userId: 'u1',
          role_name: 'Patient',
          roles: ['Patient'],
          fhirId: 'pat-1',
          ...userInfo
        }
      }
    });
  }

  function stubFetch() {
    const fetchMock = vi.fn((url: string, _init?: RequestInit) => {
      if (url.includes('csrf-token')) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ token: 'csrf-123' })
        });
      }
      return Promise.resolve({ ok: true });
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    setupAuth();
    vi.mocked(getClaimValue).mockResolvedValue(['Patient']);
    vi.mocked(modifyProfile).mockResolvedValue({ chatwootId: 'cw-1' });
    stubFetch();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('calls modifyProfile with the collapsed fullname and FHIR contact values', async () => {
    const { result } = renderHook(() => useIdentitySync());

    await result.current.syncIdentity(patientFixture, 'Jane Doe');

    expect(modifyProfile).toHaveBeenCalledWith({
      name: 'Jane Doe',
      email: 'jane@konsulin.care',
      phoneNumber: '+628123'
    });
  });

  it('still persists auth state when modifyProfile rejects', async () => {
    vi.mocked(modifyProfile).mockRejectedValue(new Error('chatwoot down'));
    const consoleSpy = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    const fetchMock = stubFetch();
    const { result } = renderHook(() => useIdentitySync());

    await result.current.syncIdentity(patientFixture, 'Jane Doe');

    expect(fetchMock.mock.calls.some(([url]) => url === '/auth/cookie')).toBe(
      true
    );
    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(vi.mocked(dbSet)).toHaveBeenCalledTimes(1);
    consoleSpy.mockRestore();
  });

  it('persists fullname, photo URL and merged roleProfiles in cookie and state', async () => {
    const fetchMock = stubFetch();
    const roleProfiles: Record<string, RoleProfile | null> = {
      Patient: {
        name: 'Jane Doe',
        photoUrl: 'https://cdn.example/avatar.png',
        resource: patientFixture
      }
    };
    const { result } = renderHook(() => useIdentitySync());

    await result.current.syncIdentity(patientFixture, 'Jane Doe', roleProfiles);

    const cookieCall = fetchMock.mock.calls.find(
      ([url]) => url === '/auth/cookie'
    );
    expect(cookieCall).toBeDefined();
    const options = cookieCall?.[1] as RequestInit;
    const payload = JSON.parse(String(options.body)) as IStateUserInfo;
    expect(payload.fullname).toBe('Jane Doe');
    expect(payload.profile_picture).toBe('https://cdn.example/avatar.png');
    expect(payload.roleProfiles).toEqual(roleProfiles);

    const action = mockDispatch.mock.calls[0]?.[0] as IActionLogin;
    expect(action.type).toBe('auth-check');
    expect(action.payload?.fullname).toBe('Jane Doe');
    expect(action.payload?.cachedAt).toEqual(expect.any(Number));
    expect(vi.mocked(dbSet)).toHaveBeenCalledWith(
      STORES.userProfile,
      expect.objectContaining({
        fullname: 'Jane Doe',
        profile_picture: 'https://cdn.example/avatar.png'
      })
    );
  });
});
