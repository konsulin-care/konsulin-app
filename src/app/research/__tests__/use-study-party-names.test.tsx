import { wrapper } from '@/__tests__/react-test-utils';
import type { StudyPartiesFormValues } from '@/app/research/study-parties-schema';
import { getAPI } from '@/services/api';
import { fetchDirectory } from '@/services/api/directory';
import type { StudyPartyDirectory } from '@/utils/fhir/study-party-names';
import { renderHook, waitFor } from '@testing-library/react';
import type { AxiosInstance } from 'axios';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudyPartyNames } from '../use-study-party-names';

vi.mock('@/services/api', () => ({ getAPI: vi.fn() }));

vi.mock('@/services/api/directory', async () => {
  const actual = await vi.importActual<
    typeof import('@/services/api/directory')
  >('@/services/api/directory');
  return { ...actual, fetchDirectory: vi.fn() };
});

const SPONSOR_ID = 'org-sponsor';
const COLLABORATOR_ID = 'org-collab';
const ROLE_ID = 'role-1';

/** Stored party resources keyed as the directory expects them. */
const DIRECTORY: StudyPartyDirectory = new Map([
  [
    `Organization/${SPONSOR_ID}`,
    {
      resourceType: 'Organization',
      id: SPONSOR_ID,
      name: 'Klinik Sehat Jiwa'
    }
  ],
  [
    `Organization/${COLLABORATOR_ID}`,
    { resourceType: 'Organization', id: COLLABORATOR_ID, name: 'Beta Org' }
  ],
  [
    `PractitionerRole/${ROLE_ID}`,
    {
      resourceType: 'PractitionerRole',
      id: ROLE_ID,
      practitioner: { reference: 'Practitioner/prac-1' }
    }
  ],
  [
    'Practitioner/prac-1',
    {
      resourceType: 'Practitioner',
      id: 'prac-1',
      name: [{ text: 'Budi Santoso' }]
    }
  ]
]);

/**
 * Builds the party form values the hook resolves names for.
 * @param overrides - party fields to replace
 * @returns form values with the stored parties by default
 */
function makeValues(
  overrides: Partial<StudyPartiesFormValues> = {}
): StudyPartiesFormValues {
  return {
    principalInvestigatorRoleId: 'pi-role',
    contactEmail: 'lead@konsulin.care',
    sponsorOrganizationId: SPONSOR_ID,
    collaboratorRoleIds: [ROLE_ID],
    collaboratorOrganizationIds: [COLLABORATOR_ID],
    newOrganizations: [],
    ...overrides
  };
}

describe('useStudyPartyNames', () => {
  beforeEach(() => {
    vi.mocked(getAPI).mockResolvedValue({} as AxiosInstance);
    vi.mocked(fetchDirectory).mockReset();
    vi.mocked(fetchDirectory).mockResolvedValue(DIRECTORY);
  });

  it('maps the stored sponsor and collaborator ids to their display names', async () => {
    const { result } = renderHook(() => useStudyPartyNames(makeValues()), {
      wrapper
    });

    await waitFor(() => {
      expect(result.current[SPONSOR_ID]).toBe('Klinik Sehat Jiwa');
    });
    expect(result.current[COLLABORATOR_ID]).toBe('Beta Org');
    expect(result.current[ROLE_ID]).toBe('Budi Santoso');
  });

  it('leaves out an id the directory resolves no name for', async () => {
    const { result } = renderHook(
      () =>
        useStudyPartyNames(
          makeValues({
            sponsorOrganizationId: 'org-lost',
            collaboratorRoleIds: []
          })
        ),
      { wrapper }
    );

    await waitFor(() => {
      expect(result.current[COLLABORATOR_ID]).toBe('Beta Org');
    });
    expect(result.current).not.toHaveProperty('org-lost');
  });
});
