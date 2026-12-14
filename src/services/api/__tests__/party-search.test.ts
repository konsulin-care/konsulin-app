import type { ApiClient } from '@/services/api';
import { FhirSystems } from '@/utils/fhir/extensions';
import type {
  Bundle,
  Organization,
  Practitioner,
  PractitionerRole
} from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findOrganizationsByRorIds,
  searchOrganizations,
  searchResearchers
} from '../party-search';

const mockAxios = { get: vi.fn() };
const API = mockAxios as unknown as ApiClient;

function makeBundle<T>(resources: T[]): Bundle<T & { resourceType: string }> {
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    entry: resources.map(resource => ({
      resource: resource as T & { resourceType: string }
    }))
  };
}

describe('searchOrganizations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests Organization by name and returns id and name pairs', async () => {
    mockAxios.get.mockResolvedValue({
      data: makeBundle<Organization>([
        { resourceType: 'Organization', id: 'org-1', name: 'Klinik Sehat' },
        { resourceType: 'Organization', id: 'org-2', name: 'Rumah Sakit' }
      ])
    });

    const organizations = await searchOrganizations('Sehat', API);

    expect(mockAxios.get).toHaveBeenCalledWith(
      '/fhir/Organization?name=Sehat&_count=20'
    );
    expect(organizations).toEqual([
      { id: 'org-1', name: 'Klinik Sehat' },
      { id: 'org-2', name: 'Rumah Sakit' }
    ]);
  });
});

describe('findOrganizationsByRorIds', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests one Organization search with comma-joined ROR identifiers and maps ROR id to stored id and name', async () => {
    mockAxios.get.mockResolvedValue({
      data: makeBundle<Organization>([
        {
          resourceType: 'Organization',
          id: 'org-1',
          name: 'Klinik Sehat',
          identifier: [{ system: 'https://ror.org', value: 'abc123456' }]
        },
        {
          resourceType: 'Organization',
          id: 'org-2',
          name: 'Rumah Sakit',
          identifier: [{ system: 'https://ror.org', value: 'def123456' }]
        }
      ])
    });

    const organizations = await findOrganizationsByRorIds(
      ['abc123456', 'def123456'],
      API
    );

    expect(mockAxios.get).toHaveBeenCalledTimes(1);
    expect(mockAxios.get).toHaveBeenCalledWith(
      '/fhir/Organization?identifier=' +
        'https%3A%2F%2Fror.org%7Cabc123456,' +
        'https%3A%2F%2Fror.org%7Cdef123456&_count=2'
    );
    expect(organizations).toEqual(
      new Map([
        ['abc123456', { id: 'org-1', name: 'Klinik Sehat' }],
        ['def123456', { id: 'org-2', name: 'Rumah Sakit' }]
      ])
    );
  });

  it('returns an empty map without a request for an empty id list', async () => {
    const organizations = await findOrganizationsByRorIds([], API);

    expect(organizations.size).toBe(0);
    expect(mockAxios.get).not.toHaveBeenCalled();
  });
});

describe('searchResearchers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('requests researcher PractitionerRoles by chained practitioner.name with the Practitioner include and returns role id, practitioner name and organization id', async () => {
    mockAxios.get.mockResolvedValue({
      data: makeBundle<PractitionerRole | Practitioner>([
        {
          resourceType: 'PractitionerRole',
          id: 'role-1',
          practitioner: { reference: 'Practitioner/prac-1' },
          organization: { reference: 'Organization/org-1' }
        },
        { resourceType: 'Practitioner', id: 'prac-1', name: [] },
        {
          resourceType: 'PractitionerRole',
          id: 'role-2',
          practitioner: { reference: 'Practitioner/prac-2' }
        },
        { resourceType: 'Practitioner', id: 'prac-2', name: [] }
      ])
    });

    const researchers = await searchResearchers('Budi', API);

    expect(mockAxios.get).toHaveBeenCalledWith(
      `/fhir/PractitionerRole?role=${FhirSystems.practitionerRole}|researcher` +
        '&practitioner.name=Budi&active=true' +
        '&_include=PractitionerRole:practitioner&_count=20'
    );
    expect(researchers).toEqual([
      {
        roleId: 'role-1',
        name: expect.any(String),
        organizationId: 'org-1'
      },
      { roleId: 'role-2', name: expect.any(String) }
    ]);
  });

  it('maps the included Practitioner name onto each role', async () => {
    mockAxios.get.mockResolvedValue({
      data: makeBundle<PractitionerRole | Practitioner>([
        {
          resourceType: 'PractitionerRole',
          id: 'role-1',
          practitioner: { reference: 'Practitioner/prac-1' },
          organization: { reference: 'Organization/org-1' }
        },
        {
          resourceType: 'Practitioner',
          id: 'prac-1',
          name: [{ given: ['Budi'], family: 'Santoso' }]
        }
      ])
    });

    const researchers = await searchResearchers('Budi', API);

    expect(researchers).toEqual([
      { roleId: 'role-1', name: 'Budi Santoso', organizationId: 'org-1' }
    ]);
  });
});

describe('short queries', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns an empty list without a request when the trimmed name is shorter than 2 characters', async () => {
    await expect(searchOrganizations(' a ', API)).resolves.toEqual([]);
    await expect(searchResearchers('  ', API)).resolves.toEqual([]);
    expect(mockAxios.get).not.toHaveBeenCalled();
  });
});
