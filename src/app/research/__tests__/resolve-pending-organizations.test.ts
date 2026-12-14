import type { PendingOrganization } from '@/app/research/pending-organization';
import { resolvePendingOrganizations } from '@/app/research/resolve-pending-organizations';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import type { StudyOrganizationRequest } from '@/services/api/study-organizations';
import type { AxiosInstance } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const createStudyOrganizations =
  vi.fn<
    (
      organizations: StudyOrganizationRequest[],
      client?: AxiosInstance
    ) => Promise<Map<string, string>>
  >();

vi.mock('@/services/api/study-organizations', () => ({
  createStudyOrganizations: (
    organizations: StudyOrganizationRequest[],
    client?: AxiosInstance
  ): Promise<Map<string, string>> =>
    createStudyOrganizations(organizations, client)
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
    createStudyOrganizations.mockResolvedValue(new Map());
  });

  it('replaces the referenced pending keys with the ids returned by the endpoint and clears newOrganizations', async () => {
    createStudyOrganizations.mockResolvedValue(
      new Map([
        [rorPending.key, 'ror-05xyzab34'],
        [addedPending.key, 'org-9']
      ])
    );

    const result = await resolvePendingOrganizations(
      API,
      valuesOf({
        sponsorOrganizationId: addedPending.key,
        collaboratorOrganizationIds: ['org-stored', rorPending.key],
        newOrganizations: [rorPending, addedPending]
      })
    );

    expect(createStudyOrganizations).toHaveBeenCalledTimes(1);
    expect(createStudyOrganizations.mock.calls[0][1]).toBe(API);
    expect(result.values.sponsorOrganizationId).toBe('org-9');
    expect(result.values.collaboratorOrganizationIds).toEqual([
      'org-stored',
      'ror-05xyzab34'
    ]);
    expect(result.values.newOrganizations).toEqual([]);
  });

  it('sends only the pending organizations the form references', async () => {
    createStudyOrganizations.mockResolvedValue(
      new Map([[rorPending.key, 'ror-05xyzab34']])
    );

    await resolvePendingOrganizations(
      API,
      valuesOf({
        newOrganizations: [
          rorPending,
          { key: 'new:unreferenced', name: 'Not Picked' }
        ]
      })
    );

    expect(createStudyOrganizations.mock.calls[0][0]).toEqual([
      {
        key: 'ror:05xyzab34',
        name: 'Pending Institute',
        rorId: '05xyzab34',
        city: 'Bandung',
        country: 'Indonesia',
        website: 'https://pending.example.org',
        aliases: ['PI']
      }
    ]);
  });

  it('issues no request when nothing is pending', async () => {
    const values = valuesOf({
      sponsorOrganizationId: 'org-stored',
      collaboratorOrganizationIds: ['org-2'],
      newOrganizations: [{ key: 'new:unreferenced', name: 'Not Picked' }]
    });

    const result = await resolvePendingOrganizations(API, values);

    expect(createStudyOrganizations).not.toHaveBeenCalled();
    expect(result.values.sponsorOrganizationId).toBe('org-stored');
    expect(result.values.collaboratorOrganizationIds).toEqual(['org-2']);
    expect(result.values.newOrganizations).toEqual([]);
  });

  it('rejects and leaves the input values untouched when the endpoint fails', async () => {
    const failure = new Error('boom');
    createStudyOrganizations.mockRejectedValue(failure);
    const values = valuesOf();

    await expect(resolvePendingOrganizations(API, values)).rejects.toBe(
      failure
    );

    expect(values.sponsorOrganizationId).toBe(rorPending.key);
    expect(values.newOrganizations).toEqual([rorPending]);
  });
});
