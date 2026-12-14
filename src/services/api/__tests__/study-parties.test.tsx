import { FhirExtensionUrls, FhirSystems } from '@/utils/fhir/extensions';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { AxiosInstance } from 'axios';
import type {
  Extension,
  Organization,
  Practitioner,
  PractitionerRole,
  ResearchStudy
} from 'fhir/r4';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hydrateStudies, useStudyCollaboratorNames } from '../study-parties';

const get = vi.fn();

const API = { get } as unknown as AxiosInstance;

vi.mock('../../api', () => ({
  getAPI: () => Promise.resolve(API)
}));

const partyExtension = (reference: string): Extension => ({
  url: FhirExtensionUrls.researchAssociatedParty,
  extension: [
    {
      url: 'role',
      valueCodeableConcept: {
        coding: [
          { system: FhirSystems.researchStudyPartyRole, code: 'collaborator' }
        ]
      }
    },
    { url: 'party', valueReference: { reference } }
  ]
});

const makeStudy = (id: string): ResearchStudy => ({
  resourceType: 'ResearchStudy',
  id,
  status: 'active',
  principalInvestigator: { reference: 'PractitionerRole/role-1' },
  sponsor: { reference: 'Organization/org-1' },
  extension: [partyExtension('Organization/org-1')]
});

const practitionerStudy: ResearchStudy = {
  ...makeStudy('s2'),
  extension: [partyExtension('PractitionerRole/role-1')]
};

const role: PractitionerRole = {
  resourceType: 'PractitionerRole',
  id: 'role-1',
  practitioner: { reference: 'Practitioner/prac-1' }
};

const practitioner: Practitioner = {
  resourceType: 'Practitioner',
  id: 'prac-1',
  name: [{ given: ['Ada'], family: 'Lovelace' }]
};

const organization: Organization = {
  resourceType: 'Organization',
  id: 'org-1',
  name: 'Konsulin'
};

/** Build a searchset bundle from the given resources. */
function makeBundle(...resources: unknown[]) {
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    entry: resources.map(resource => ({ resource }))
  };
}

/** Resolve every directory request with the matching study-party bundle. */
function directoryHandler(url: string) {
  if (url.startsWith('/fhir/PractitionerRole?')) {
    return makeBundle(role, practitioner);
  }
  if (url.startsWith('/fhir/Organization?')) {
    return makeBundle(organization);
  }
  return makeBundle();
}

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('hydrateStudies', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('resolves PI and sponsor displays from the directory', async () => {
    get.mockImplementation(async (url: string) => ({
      data: directoryHandler(url)
    }));
    const items = [{ study: makeStudy('s1'), batches: [] }];

    const result = await hydrateStudies(new QueryClient(), items, API);

    expect(result[0].study.principalInvestigator?.display).toBe('Ada Lovelace');
    expect(result[0].study.sponsor?.display).toBe('Konsulin');
    const urls = get.mock.calls.map(call => String(call[0]));
    expect(urls).toEqual([
      '/fhir/PractitionerRole?_id=role-1&_include=PractitionerRole:practitioner&_include=PractitionerRole:organization&_count=100',
      '/fhir/Organization?_id=org-1&_count=100'
    ]);
  });

  it('returns the items unchanged when the lookup fails', async () => {
    get.mockImplementation(async () => {
      throw new Error('directory unavailable');
    });
    const items = [{ study: makeStudy('s1'), batches: [] }];

    const result = await hydrateStudies(new QueryClient(), items, API);

    expect(result).toBe(items);
    expect(result[0].study.principalInvestigator?.display).toBeUndefined();
  });
});

describe('useStudyCollaboratorNames', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('resolves a practitioner collaborator seeded by hydrateStudies', async () => {
    get.mockImplementation(async (url: string) => ({
      data: directoryHandler(url)
    }));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } }
    });
    await hydrateStudies(
      client,
      [{ study: practitionerStudy, batches: [] }],
      API
    );
    get.mockReset();

    const { result } = renderHook(
      () => useStudyCollaboratorNames(practitionerStudy),
      {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        )
      }
    );

    await waitFor(() =>
      expect(result.current.data).toEqual([
        {
          reference: 'PractitionerRole/role-1',
          kind: 'researcher',
          name: 'Ada Lovelace'
        }
      ])
    );
    expect(get).not.toHaveBeenCalled();
  });

  it('resolves collaborator names for a study', async () => {
    get.mockImplementation(async (url: string) => ({
      data: directoryHandler(url)
    }));
    const { result } = renderHook(
      () => useStudyCollaboratorNames(makeStudy('s1')),
      { wrapper }
    );

    await waitFor(() =>
      expect(result.current.data).toEqual([
        {
          reference: 'Organization/org-1',
          kind: 'organization',
          name: 'Konsulin'
        }
      ])
    );
  });

  it('is disabled without a study', () => {
    const { result } = renderHook(() => useStudyCollaboratorNames(undefined), {
      wrapper
    });

    expect(result.current.fetchStatus).toBe('idle');
    expect(get).not.toHaveBeenCalled();
  });
});
