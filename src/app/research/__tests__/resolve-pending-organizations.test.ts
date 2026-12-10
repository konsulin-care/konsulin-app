import type { PendingOrganization } from '@/app/research/pending-organization';
import { resolvePendingOrganizations } from '@/app/research/resolve-pending-organizations';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { OrganizationSearchResult } from '@/services/api/party-search';
import type { AxiosInstance } from 'axios';
import type { BundleEntry } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Read the name of an Organization bundle entry.
 *
 * @param entry - The bundle entry to inspect.
 * @returns The organization name, or undefined for other resources.
 */
function organizationNameOf(entry: BundleEntry): string | undefined {
  const resource = entry.resource;
  return resource?.resourceType === 'Organization' ? resource.name : undefined;
}

const findOrganizationsByRorIds =
  vi.fn<
    (
      api: AxiosInstance,
      rorIds: string[]
    ) => Promise<Map<string, OrganizationSearchResult>>
  >();

vi.mock('@/services/api/party-search', () => ({
  findOrganizationsByRorIds: (
    api: AxiosInstance,
    rorIds: string[]
  ): Promise<Map<string, OrganizationSearchResult>> =>
    findOrganizationsByRorIds(api, rorIds)
}));

const API = {} as AxiosInstance;

const rorPending: PendingOrganization = {
  key: 'ror:05xyzab34',
  name: 'Pending Institute',
  rorId: '05xyzab34',
  city: 'Bandung',
  country: 'Indonesia',
  website: 'https://pending.example.org',
  aliases: ['PI']
};

const addedPending: PendingOrganization = {
  key: 'new:11111111-1111-1111-1111-111111111111',
  name: 'Typed Clinic',
  country: 'Indonesia'
};

function valuesOf(
  overrides?: Partial<StudyPartiesFormValues>
): StudyPartiesFormValues {
  return {
    principalInvestigatorRoleId: 'role-1',
    contactEmail: '',
    sponsorOrganizationId: rorPending.key,
    collaboratorRoleIds: [],
    collaboratorOrganizationIds: [],
    newOrganizations: [rorPending],
    ...overrides
  };
}

describe('resolvePendingOrganizations', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    findOrganizationsByRorIds.mockResolvedValue(new Map());
  });

  it('replaces a stored ROR pending organization with its stored id and creates no entry', async () => {
    findOrganizationsByRorIds.mockResolvedValue(
      new Map([['05xyzab34', { id: 'org-1', name: 'Pending Institute' }]])
    );

    const result = await resolvePendingOrganizations(API, valuesOf());

    expect(result.entries).toEqual([]);
    expect(result.values.sponsorOrganizationId).toBe('org-1');
    expect(result.values.newOrganizations).toEqual([]);
    expect(findOrganizationsByRorIds).toHaveBeenCalledTimes(1);
    expect(findOrganizationsByRorIds).toHaveBeenCalledWith(API, ['05xyzab34']);
  });

  it('creates a POST entry with urn:uuid, ROR identifier and ifNoneExist for a missing ROR organization', async () => {
    const result = await resolvePendingOrganizations(API, valuesOf());

    expect(result.entries).toHaveLength(1);
    const entry = result.entries[0];
    expect(entry.fullUrl).toMatch(/^urn:uuid:/);
    expect(entry.resource).toEqual({
      resourceType: 'Organization',
      active: true,
      name: 'Pending Institute',
      alias: ['PI'],
      identifier: [{ system: 'https://ror.org', value: '05xyzab34' }],
      address: [{ city: 'Bandung', country: 'Indonesia' }],
      telecom: [{ system: 'url', value: 'https://pending.example.org' }]
    });
    expect(entry.request).toEqual({
      method: 'POST',
      url: 'Organization',
      ifNoneExist: 'identifier=https://ror.org|05xyzab34'
    });
    expect(result.values.sponsorOrganizationId).toBe(entry.fullUrl);
  });

  it('creates a POST entry without identifier or ifNoneExist for a user-added organization and drops unreferenced pending organizations', async () => {
    const result = await resolvePendingOrganizations(
      API,
      valuesOf({
        sponsorOrganizationId: addedPending.key,
        collaboratorOrganizationIds: [rorPending.key],
        newOrganizations: [
          rorPending,
          addedPending,
          { key: 'new:unreferenced', name: 'Not Picked' }
        ]
      })
    );

    expect(findOrganizationsByRorIds).toHaveBeenCalledWith(API, ['05xyzab34']);
    expect(result.entries).toHaveLength(2);

    const added = result.entries.find(
      entry => organizationNameOf(entry) === 'Typed Clinic'
    );
    expect(added?.resource).toEqual({
      resourceType: 'Organization',
      active: true,
      name: 'Typed Clinic',
      address: [{ country: 'Indonesia' }]
    });
    expect(added?.request).toEqual({ method: 'POST', url: 'Organization' });
    expect(result.values.sponsorOrganizationId).toBe(added?.fullUrl);

    const unreferenced = result.entries.find(
      entry => organizationNameOf(entry) === 'Not Picked'
    );
    expect(unreferenced).toBeUndefined();
    expect(result.values.newOrganizations).toEqual([]);
    expect(result.values.collaboratorOrganizationIds).toHaveLength(1);
    expect(result.values.collaboratorOrganizationIds?.[0]).toMatch(
      /^urn:uuid:/
    );
  });
});
