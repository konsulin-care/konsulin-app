import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useStudyById } from '../research-study';

const fetchStudiesByIds = vi.fn();
const fetchDirectory = vi.fn();

vi.mock('../research-catalogue', () => ({
  fetchStudiesByIds: (...args: unknown[]) => fetchStudiesByIds(...args)
}));
vi.mock('../directory', () => ({
  fetchDirectory: (...args: unknown[]) => fetchDirectory(...args)
}));
vi.mock('../../api', () => ({
  getAPI: () => Promise.resolve({})
}));

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } }
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe('useStudyById', () => {
  beforeEach(() => {
    fetchStudiesByIds.mockReset();
    fetchDirectory.mockReset();
  });

  it('loads the study by id with its batches', async () => {
    const progress = { study: { id: 's1', status: 'completed' }, batches: [] };
    fetchStudiesByIds.mockResolvedValue([progress]);
    const { result } = renderHook(() => useStudyById('s1'), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual(progress));
    expect(fetchStudiesByIds.mock.calls[0][1]).toEqual(['s1']);
  });

  it('resolves PI and sponsor displays from the directory', async () => {
    const progress = {
      study: {
        resourceType: 'ResearchStudy',
        id: 's1',
        status: 'completed',
        principalInvestigator: { reference: 'PractitionerRole/role-1' },
        sponsor: { reference: 'Organization/org-1' }
      },
      batches: []
    };
    fetchStudiesByIds.mockResolvedValue([progress]);
    fetchDirectory.mockResolvedValue(
      new Map([
        [
          'PractitionerRole/role-1',
          {
            resourceType: 'PractitionerRole',
            id: 'role-1',
            practitioner: { reference: 'Practitioner/prac-1' }
          }
        ],
        [
          'Practitioner/prac-1',
          {
            resourceType: 'Practitioner',
            id: 'prac-1',
            name: [{ given: ['Ada'], family: 'Lovelace' }]
          }
        ],
        [
          'Organization/org-1',
          { resourceType: 'Organization', id: 'org-1', name: 'Konsulin' }
        ]
      ])
    );

    const { result } = renderHook(() => useStudyById('s1'), { wrapper });

    await waitFor(() =>
      expect(result.current.data?.study.principalInvestigator?.display).toBe(
        'Ada Lovelace'
      )
    );
    expect(result.current.data?.study.sponsor?.display).toBe('Konsulin');
    expect(fetchDirectory.mock.calls[0][2]).toEqual([
      'PractitionerRole/role-1',
      'Organization/org-1'
    ]);
  });

  it('resolves to null when nothing is found', async () => {
    fetchStudiesByIds.mockResolvedValue([]);
    const { result } = renderHook(() => useStudyById('x'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });
});
