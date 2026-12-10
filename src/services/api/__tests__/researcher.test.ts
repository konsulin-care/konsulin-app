import { FhirSystems } from '@/utils/fhir/extensions';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { Bundle, PlanDefinition, ResearchStudy } from 'fhir/r4';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  parseResearcherDashboardBundle,
  useResearcherDashboard
} from '../researcher';

vi.mock('@/services/api', () => ({
  getAPI: vi.fn()
}));

vi.mock('../researcher-roles', () => ({
  fetchResearcherRoles: vi.fn()
}));

import { getAPI } from '@/services/api';
import { fetchResearcherRoles } from '../researcher-roles';

const mockAxios = { get: vi.fn() };

function makeWrapper(queryClient: QueryClient) {
  return function TestWrapper({ children }: { children: ReactNode }) {
    return createElement(
      QueryClientProvider,
      { client: queryClient },
      children
    );
  };
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
}

function makeStudy(id: string, protocolRefs: string[] = []): ResearchStudy {
  return {
    resourceType: 'ResearchStudy',
    id,
    status: 'active',
    title: `Study ${id}`,
    description: `Description for ${id}`,
    period: { start: '2026-08-01', end: '2027-07-31' },
    principalInvestigator: { reference: 'Practitioner/test-id' },
    protocol: protocolRefs.map(reference => ({ reference }))
  };
}

function makePlan(
  id: string,
  start = '2026-08-01',
  end = '2026-08-31',
  questionnaireIds: string[] = ['phq2', 'big-five-inventory']
): PlanDefinition {
  return {
    resourceType: 'PlanDefinition',
    id,
    status: 'active',
    effectivePeriod: { start, end },
    action: questionnaireIds.map(qId => ({
      definitionCanonical: `Questionnaire/${qId}`
    }))
  };
}

function makeStudiesBundle(
  studies: ResearchStudy[],
  plans: PlanDefinition[]
): Bundle {
  return {
    resourceType: 'Bundle',
    type: 'searchset',
    entry: [
      ...studies.map(study => ({
        resource: study,
        search: { mode: 'match' as const }
      })),
      ...plans.map(plan => ({
        resource: plan,
        search: { mode: 'include' as const }
      }))
    ]
  };
}

describe('parseResearcherDashboardBundle', () => {
  it('returns empty array when no studies in bundle', () => {
    const bundle = makeStudiesBundle([], []);
    const result = parseResearcherDashboardBundle(bundle, 0);
    expect(result.studies).toEqual([]);
    expect(result.totalParticipants).toBe(0);
  });

  it('parses studies with their batches', () => {
    const study = makeStudy('study-1', [
      'PlanDefinition/batch-1',
      'PlanDefinition/batch-2'
    ]);
    const batch1 = makePlan('batch-1', '2026-08-01', '2026-08-31');
    const batch2 = makePlan('batch-2', '2026-09-01', '2026-09-30');
    const bundle = makeStudiesBundle([study], [batch1, batch2]);

    const result = parseResearcherDashboardBundle(bundle, 0);

    expect(result.studies).toHaveLength(1);
    expect(result.studies[0].study.id).toBe('study-1');
    expect(result.studies[0].batches).toHaveLength(2);
    expect(result.studies[0].batches[0].id).toBe('batch-1');
    expect(result.studies[0].batches[1].id).toBe('batch-2');
  });

  it('identifies current batch based on today date', () => {
    const study = makeStudy('study-1', ['PlanDefinition/batch-1']);
    const batch1 = makePlan('batch-1', '2026-01-01', '2026-12-31', ['phq2']);
    const bundle = makeStudiesBundle([study], [batch1]);

    const result = parseResearcherDashboardBundle(bundle, 0);

    expect(result.studies[0].currentBatch?.id).toBe('batch-1');
  });

  it('calculates days remaining for current batch', () => {
    const study = makeStudy('study-1', ['PlanDefinition/batch-1']);
    const batch1 = makePlan('batch-1', '2026-08-01', '2026-12-31');
    const bundle = makeStudiesBundle([study], [batch1]);

    const result = parseResearcherDashboardBundle(bundle, 0);

    expect(result.studies[0].daysRemaining).toBeGreaterThan(0);
  });

  it('sets currentBatch to null when no batch contains today', () => {
    const study = makeStudy('study-1', ['PlanDefinition/batch-1']);
    const batch1 = makePlan('batch-1', '2026-06-01', '2026-06-30');
    const bundle = makeStudiesBundle([study], [batch1]);

    const result = parseResearcherDashboardBundle(bundle, 0);

    expect(result.studies[0].currentBatch).toBeNull();
    expect(result.studies[0].daysRemaining).toBe(0);
  });

  it('uses the Jakarta local date for the current batch lookup', () => {
    const originalTz = process.env.TZ;
    process.env.TZ = 'Asia/Jakarta';
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-31T18:00:00Z'));

    try {
      const study = makeStudy('study-1', ['PlanDefinition/batch-1']);
      const batch1 = makePlan('batch-1', '2026-11-01', '2026-11-30');
      const bundle = makeStudiesBundle([study], [batch1]);

      const result = parseResearcherDashboardBundle(bundle, 0);

      expect(result.studies[0].currentBatch?.id).toBe('batch-1');
    } finally {
      vi.useRealTimers();
      if (originalTz === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = originalTz;
      }
    }
  });

  it('includes totalParticipants from count bundle', () => {
    const study = makeStudy('study-1', ['PlanDefinition/batch-1']);
    const batch1 = makePlan('batch-1');
    const bundle = makeStudiesBundle([study], [batch1]);

    const result = parseResearcherDashboardBundle(bundle, 42);

    expect(result.totalParticipants).toBe(42);
  });

  it('handles multiple studies', () => {
    const study1 = makeStudy('study-1', ['PlanDefinition/batch-1']);
    const study2 = makeStudy('study-2', ['PlanDefinition/batch-2']);
    const batch1 = makePlan('batch-1');
    const batch2 = makePlan('batch-2');
    const bundle = makeStudiesBundle([study1, study2], [batch1, batch2]);

    const result = parseResearcherDashboardBundle(bundle, 10);

    expect(result.studies).toHaveLength(2);
    expect(result.studies[0].study.id).toBe('study-1');
    expect(result.studies[1].study.id).toBe('study-2');
  });

  it('handles study with no protocol references', () => {
    const study = makeStudy('study-1', []);
    const bundle = makeStudiesBundle([study], []);

    const result = parseResearcherDashboardBundle(bundle, 0);

    expect(result.studies).toHaveLength(1);
    expect(result.studies[0].batches).toEqual([]);
    expect(result.studies[0].currentBatch).toBeNull();
  });
});

describe('useResearcherDashboard requests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getAPI).mockResolvedValue(
      mockAxios as unknown as Awaited<ReturnType<typeof getAPI>>
    );
    vi.mocked(fetchResearcherRoles).mockResolvedValue([]);
    mockAxios.get.mockResolvedValue({ data: makeStudiesBundle([], []) });
  });

  it('queries studies with the lowercase principalinvestigator code for every role plus the legacy practitioner', async () => {
    vi.mocked(fetchResearcherRoles).mockResolvedValue([
      { id: 'role-1', organizationId: 'org-1' },
      { id: 'role-2' }
    ]);

    renderHook(() => useResearcherDashboard('prac-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(mockAxios.get).toHaveBeenCalled();
    });

    const urls = mockAxios.get.mock.calls.map(call => String(call[0]));
    const studiesUrls = urls.filter(url =>
      url.includes('/fhir/ResearchStudy?')
    );

    expect(
      studiesUrls.some(url =>
        url.includes(
          'principalinvestigator=PractitionerRole/role-1,PractitionerRole/role-2,Practitioner/prac-1'
        )
      )
    ).toBe(true);
    expect(urls.join(' ')).not.toContain('principalInvestigator');
    for (const url of studiesUrls) {
      expect(url).toContain('_include=ResearchStudy:protocol');
      expect(url).toContain('_count=50');
    }
  });

  it('queries studies by sponsor and by collaborator tags for the role organization and role ids', async () => {
    vi.mocked(fetchResearcherRoles).mockResolvedValue([
      { id: 'role-1', organizationId: 'org-1' },
      { id: 'role-2' }
    ]);

    renderHook(() => useResearcherDashboard('prac-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(mockAxios.get).toHaveBeenCalled();
    });

    const urls = mockAxios.get.mock.calls.map(call => String(call[0]));

    expect(urls.some(url => url.includes('sponsor=Organization/org-1'))).toBe(
      true
    );

    const orgTag = encodeURIComponent(
      `${FhirSystems.researchCollaboratorOrganization}|org-1`
    );
    const roleTagOne = encodeURIComponent(
      `${FhirSystems.researchCollaboratorPractitionerRole}|role-1`
    );
    const roleTagTwo = encodeURIComponent(
      `${FhirSystems.researchCollaboratorPractitionerRole}|role-2`
    );

    expect(
      urls.some(url =>
        url.includes(`_tag=${orgTag},${roleTagOne},${roleTagTwo}`)
      )
    ).toBe(true);
  });

  it('skips the sponsor and collaborator searches when there are no ids', async () => {
    renderHook(() => useResearcherDashboard('prac-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(mockAxios.get).toHaveBeenCalled();
    });

    const urls = mockAxios.get.mock.calls.map(call => String(call[0]));

    expect(urls.some(url => url.includes('sponsor='))).toBe(false);
    expect(urls.some(url => url.includes('_tag='))).toBe(false);
    expect(
      urls.filter(url => url.includes('/fhir/ResearchStudy?'))
    ).toHaveLength(1);
  });

  it('merges the three bundles so a study matched several times appears once with its batches', async () => {
    vi.mocked(fetchResearcherRoles).mockResolvedValue([
      { id: 'role-1', organizationId: 'org-1' }
    ]);

    const study = makeStudy('study-1', [
      'PlanDefinition/batch-1',
      'PlanDefinition/batch-2'
    ]);
    const batchOne = makePlan('batch-1', '2026-08-01', '2026-08-31');
    const batchTwo = makePlan('batch-2', '2026-09-01', '2026-09-30');

    mockAxios.get.mockImplementation((url: string) => {
      if (url.includes('/fhir/QuestionnaireResponse?')) {
        return Promise.resolve({ data: { total: 3 } });
      }
      if (url.includes('principalinvestigator=')) {
        return Promise.resolve({
          data: makeStudiesBundle([study], [batchOne])
        });
      }
      if (url.includes('sponsor=')) {
        return Promise.resolve({
          data: makeStudiesBundle([study], [batchTwo])
        });
      }
      if (url.includes('_tag=')) {
        return Promise.resolve({
          data: makeStudiesBundle([study], [batchOne])
        });
      }
      return Promise.resolve({ data: { total: 3 } });
    });

    const { result } = renderHook(() => useResearcherDashboard('prac-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(result.current.data?.studies).toHaveLength(1);
    expect(result.current.data?.studies[0].study.id).toBe('study-1');
    expect(
      result.current.data?.studies[0].batches.map(batch => batch.id)
    ).toEqual(['batch-1', 'batch-2']);
    expect(result.current.data?.totalParticipants).toBe(3);
  });

  it('resolves PI and sponsor displays from the directory', async () => {
    const study: ResearchStudy = {
      ...makeStudy('study-1', ['PlanDefinition/batch-1']),
      principalInvestigator: { reference: 'PractitionerRole/role-1' },
      sponsor: { reference: 'Organization/org-1' }
    };

    mockAxios.get.mockImplementation((url: string) => {
      if (url.startsWith('/fhir/PractitionerRole?')) {
        return Promise.resolve({
          data: {
            resourceType: 'Bundle',
            type: 'searchset',
            entry: [
              {
                resource: {
                  resourceType: 'PractitionerRole',
                  id: 'role-1',
                  practitioner: { reference: 'Practitioner/prac-1' }
                }
              },
              {
                resource: {
                  resourceType: 'Practitioner',
                  id: 'prac-1',
                  name: [{ given: ['Ada'], family: 'Lovelace' }]
                }
              }
            ]
          }
        });
      }
      if (url.startsWith('/fhir/Organization?')) {
        return Promise.resolve({
          data: {
            resourceType: 'Bundle',
            type: 'searchset',
            entry: [
              {
                resource: {
                  resourceType: 'Organization',
                  id: 'org-1',
                  name: 'Konsulin'
                }
              }
            ]
          }
        });
      }
      if (url.includes('/fhir/ResearchStudy?')) {
        return Promise.resolve({
          data: makeStudiesBundle([study], [makePlan('batch-1')])
        });
      }
      return Promise.resolve({ data: { total: 0 } });
    });

    const { result } = renderHook(() => useResearcherDashboard('prac-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() =>
      expect(
        result.current.data?.studies[0].study.principalInvestigator?.display
      ).toBe('Ada Lovelace')
    );
    expect(result.current.data?.studies[0].study.sponsor?.display).toBe(
      'Konsulin'
    );
  });

  it('counts study-joined responses across the researcher study ids', async () => {
    mockAxios.get.mockImplementation((url: string) => {
      if (url.includes('/fhir/ResearchStudy?')) {
        return Promise.resolve({
          data: makeStudiesBundle(
            [makeStudy('study-1'), makeStudy('study-2')],
            []
          )
        });
      }
      return Promise.resolve({ data: { total: 7 } });
    });

    const { result } = renderHook(() => useResearcherDashboard('prac-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const urls = mockAxios.get.mock.calls.map(call => String(call[0]));
    const countUrl = urls.find(url =>
      url.includes('/fhir/QuestionnaireResponse?')
    );

    expect(countUrl).toBeDefined();
    expect(countUrl).toContain('study-1');
    expect(countUrl).toContain('study-2');
    expect(countUrl).toContain('_summary=count');
    expect(urls.some(url => url.includes('/fhir/ResearchSubject?'))).toBe(
      false
    );
    expect(result.current.data?.totalParticipants).toBe(7);
  });

  it('skips the joined count request when the participant total is disabled', async () => {
    mockAxios.get.mockImplementation((url: string) => {
      if (url.includes('/fhir/ResearchStudy?')) {
        return Promise.resolve({
          data: makeStudiesBundle(
            [makeStudy('study-1'), makeStudy('study-2')],
            []
          )
        });
      }
      return Promise.resolve({ data: { total: 7 } });
    });

    const { result } = renderHook(
      () =>
        useResearcherDashboard('prac-1', { includeParticipantTotal: false }),
      { wrapper: makeWrapper(makeQueryClient()) }
    );

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const urls = mockAxios.get.mock.calls.map(call => String(call[0]));
    expect(urls.some(url => url.includes('/fhir/QuestionnaireResponse?'))).toBe(
      false
    );
    expect(result.current.data?.totalParticipants).toBe(0);
  });

  it('skips the count request and returns 0 when there are no studies', async () => {
    const { result } = renderHook(() => useResearcherDashboard('prac-1'), {
      wrapper: makeWrapper(makeQueryClient())
    });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(mockAxios.get).toHaveBeenCalledTimes(1);
    const urls = mockAxios.get.mock.calls.map(call => String(call[0]));
    expect(urls.some(url => url.includes('/fhir/QuestionnaireResponse?'))).toBe(
      false
    );
    expect(result.current.data?.totalParticipants).toBe(0);
  });
});
