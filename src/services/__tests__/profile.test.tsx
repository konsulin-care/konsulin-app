import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import type { Practitioner } from 'fhir/r4';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

vi.mock('@/services/api-request', () => ({
  apiRequest: vi.fn(),
  apiRequestWithStatus: vi.fn()
}));

import { apiRequest, apiRequestWithStatus } from '@/services/api-request';
import {
  checkEmailExists,
  createProfile,
  getProfileById,
  getProfileByIdentifier,
  modifyProfile,
  signupByEmail,
  uploadAvatar,
  useUpdateProfile
} from '@/services/profile';

const practitionerFixture: Practitioner = {
  resourceType: 'Practitioner',
  id: 'practitioner-1',
  active: true,
  name: [{ use: 'official', given: ['Jane'], family: 'Doe' }],
  telecom: [{ system: 'email', value: 'jane@konsulin.care' }]
};

describe('profile service — Practitioner resource support', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches a Practitioner profile by FHIR id and type', async () => {
    vi.mocked(apiRequest).mockResolvedValue(practitionerFixture);

    const result = await getProfileById('practitioner-1', 'Practitioner');

    expect(apiRequest).toHaveBeenCalledWith(
      'GET',
      '/fhir/Practitioner/practitioner-1',
      {}
    );
    expect(result).toEqual(practitionerFixture);
  });

  it('creates a profile through apiRequest with a body', async () => {
    vi.mocked(apiRequest).mockResolvedValue(practitionerFixture);

    const result = await createProfile({
      userId: 'user-1',
      email: 'jane@konsulin.care',
      phoneNumber: '',
      type: 'Practitioner'
    });

    expect(apiRequest).toHaveBeenCalledWith(
      'POST',
      '/fhir/Practitioner',
      expect.objectContaining({ body: expect.any(Object) })
    );
    expect(result).toEqual(practitionerFixture);
  });

  it('looks up a profile by identifier using params', async () => {
    vi.mocked(apiRequest).mockResolvedValue({
      entry: [{ resource: practitionerFixture }]
    });

    const result = await getProfileByIdentifier({
      userId: 'user-1',
      type: 'Practitioner'
    });

    expect(apiRequest).toHaveBeenCalledWith('GET', '/fhir/Practitioner', {
      params: { identifier: 'https://login.konsulin.care/userid|user-1' }
    });
    expect(result).toEqual(practitionerFixture);
  });

  it('checks email existence using params', async () => {
    const response = {
      exists: false,
      patientIds: [],
      practitionerIds: [],
      status: 'ok'
    };
    vi.mocked(apiRequest).mockResolvedValue(response);

    const result = await checkEmailExists('jane@konsulin.care');

    expect(apiRequest).toHaveBeenCalledWith(
      'GET',
      '/api/v1/auth/passwordless/email/exists',
      { params: { email: 'jane@konsulin.care' } }
    );
    expect(result).toEqual(response);
  });

  it('signs up by email through apiRequest with a body', async () => {
    vi.mocked(apiRequest).mockResolvedValue({ status: 'OK' });

    const result = await signupByEmail('jane@konsulin.care');

    expect(apiRequest).toHaveBeenCalledWith(
      'POST',
      '/api/v1/auth/signinup/code',
      {
        body: {
          email: 'jane@konsulin.care',
          shouldTryLinkingWithSessionUser: false
        }
      }
    );
    expect(result).toEqual({ status: 'OK' });
  });

  it('PUTs a full Practitioner resource via useUpdateProfile', async () => {
    vi.mocked(apiRequest).mockResolvedValue(practitionerFixture);

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(() => useUpdateProfile(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ payload: practitionerFixture });
    });

    expect(apiRequest).toHaveBeenCalledWith(
      'PUT',
      '/fhir/Practitioner/practitioner-1',
      { body: practitionerFixture }
    );
  });

  it('returns the modify-profile result when the request resolves', async () => {
    vi.mocked(apiRequestWithStatus).mockResolvedValue({
      status: 200,
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            chatwoot_id: 12,
            email: 'jane@konsulin.care',
            phone_number: '+628123'
          }
        ]
      }
    });

    const result = await modifyProfile({
      name: 'Jane Doe',
      email: 'jane@konsulin.care',
      phoneNumber: '628123'
    });

    expect(apiRequestWithStatus).toHaveBeenCalledWith(
      'POST',
      '/api/v1/hook/automation/modify-profile',
      {
        body: {
          name: 'Jane Doe',
          email: 'jane@konsulin.care',
          phoneNumber: '+628123'
        }
      }
    );
    expect(result).toEqual({
      chatwootId: '12',
      email: 'jane@konsulin.care',
      phoneNumber: '+628123'
    });
  });

  it('prefers camelCase phoneNumber over phone_number in modify-profile', async () => {
    vi.mocked(apiRequestWithStatus).mockResolvedValue({
      status: 200,
      data: {
        success: true,
        message: 'ok',
        data: [
          {
            chatwoot_id: 12,
            phone_number: '+620000',
            phoneNumber: '+628123'
          }
        ]
      }
    });

    const result = await modifyProfile({
      name: 'Jane Doe',
      phoneNumber: '628123'
    });

    expect(result.phoneNumber).toBe('+628123');
  });

  it('propagates modify-profile rejection', async () => {
    const error = new Error('request failed');
    vi.mocked(apiRequestWithStatus).mockRejectedValue(error);

    await expect(
      modifyProfile({ name: 'Jane Doe', email: 'jane@konsulin.care' })
    ).rejects.toBe(error);
  });

  it('returns the uploaded avatar url when the request resolves', async () => {
    vi.mocked(apiRequestWithStatus).mockResolvedValue({
      status: 200,
      data: {
        success: true,
        message: 'ok',
        data: [{ avatar_url: 'https://chatwoot.example/avatar.png' }]
      }
    });

    const result = await uploadAvatar('12', new Blob(['x']));

    expect(apiRequestWithStatus).toHaveBeenCalledWith(
      'POST',
      '/api/v1/hook/automation/update-avatar',
      {
        body: expect.any(FormData),
        headers: { 'Content-Type': 'multipart/form-data' }
      }
    );
    expect(result).toBe('https://chatwoot.example/avatar.png');
  });

  it('propagates uploadAvatar rejection', async () => {
    const error = new Error('upload failed');
    vi.mocked(apiRequestWithStatus).mockRejectedValue(error);

    await expect(uploadAvatar('12', new Blob(['x']))).rejects.toBe(error);
  });
});
