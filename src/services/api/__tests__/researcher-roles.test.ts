// @vitest-environment jsdom
import { FhirSystems } from '@/utils/fhir/extensions';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { AxiosInstance } from 'axios';
import type { Bundle, PractitionerRole } from 'fhir/r4';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchResearcherRoles, useResearcherRoles } from '../researcher-roles';

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

import { getAPI } from '@/services/api';

const mockAxios = { get: vi.fn() };

const RESEARCHER_ROLE_QUERY = `${FhirSystems.practitionerRole}|researcher`;

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
}

function makeWrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: ReactNode }) {
    return createElement(
      QueryClientProvider,
      { client: queryClient },
      children
    );
  };
}

function makeRoleBundle(roles: PractitionerRole[]): Bundle<PractitionerRole> {
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    entry: roles.map(resource => ({ resource }))
  };
}

describe('fetchResearcherRoles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAxios.get.mockReset();
  });

  it('requests active researcher PractitionerRoles scoped to the practitioner', async () => {
    mockAxios.get.mockResolvedValue({ data: makeRoleBundle([]) });

    await fetchResearcherRoles(
      mockAxios as unknown as AxiosInstance,
      'practitioner-1'
    );

    expect(mockAxios.get).toHaveBeenCalledWith(
      '/fhir/PractitionerRole?practitioner=Practitioner/practitioner-1' +
        `&role=${RESEARCHER_ROLE_QUERY}&active=true`
    );
  });

  it('maps each role to its id and organization id', async () => {
    mockAxios.get.mockResolvedValue({
      data: makeRoleBundle([
        {
          resourceType: 'PractitionerRole',
          id: 'role-1',
          organization: { reference: 'Organization/org-1' }
        },
        {
          resourceType: 'PractitionerRole',
          id: 'role-2'
        }
      ])
    });

    const roles = await fetchResearcherRoles(
      mockAxios as unknown as AxiosInstance,
      'practitioner-1'
    );

    expect(roles).toEqual([
      { id: 'role-1', organizationId: 'org-1' },
      { id: 'role-2' }
    ]);
  });
});

describe('useResearcherRoles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAxios.get.mockReset();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
  });

  it('makes no request when the practitioner id is undefined', () => {
    const { result } = renderHook(() => useResearcherRoles(undefined), {
      wrapper: makeWrapper(makeQueryClient())
    });

    expect(result.current.isPending).toBe(true);
    expect(result.current.fetchStatus).toBe('idle');
    expect(mockAxios.get).not.toHaveBeenCalled();
    expect(getAPI).not.toHaveBeenCalled();
  });

  it('fetches the roles once a practitioner id is known', async () => {
    mockAxios.get.mockResolvedValue({
      data: makeRoleBundle([
        {
          resourceType: 'PractitionerRole',
          id: 'role-1',
          organization: { reference: 'Organization/org-1' }
        }
      ])
    });

    const { result } = renderHook(() => useResearcherRoles('practitioner-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current.data).toEqual([
        { id: 'role-1', organizationId: 'org-1' }
      ]);
    });
  });
});
