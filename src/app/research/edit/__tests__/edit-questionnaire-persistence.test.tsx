import {
  createQueryClient,
  renderWithQuery
} from '@/__tests__/react-test-utils';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlanDefinition, ResearchStudy } from 'fhir/r4';
import { useSearchParams } from 'next/navigation';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EditResearchForm from '../research-form';
import { submitEditStudy } from '../submit-helpers';

vi.mock('@/i18n', async () =>
  (await import('@/__tests__/mocks/i18n-mock')).i18nMockFactory()
);

vi.mock('@/context/auth/authContext', async () => ({
  ...(await import('@/__tests__/mocks/research-form')).researcherAuthMock
}));

vi.mock('@/services/api', () => ({
  getAPI: () =>
    Promise.resolve({
      get: vi.fn().mockResolvedValue({
        data: {
          entry: [
            { resource: { id: 'phq9', title: 'PHQ-9', status: 'active' } },
            { resource: { id: 'gad7', title: 'GAD-7', status: 'active' } },
            { resource: { id: 'who5', title: 'WHO-5', status: 'active' } }
          ]
        }
      }),
      post: vi.fn().mockResolvedValue({ data: { id: 'new-id' } })
    })
}));

vi.mock('next/navigation', async () => ({
  ...(await import('@/__tests__/mocks/research-form')).researchRouterMock,
  usePathname: () => '/research/edit',
  useSearchParams: vi.fn()
}));

const mockStudy: ResearchStudy = {
  resourceType: 'ResearchStudy',
  id: 'study-1',
  title: 'Test Study',
  description: 'A test study',
  status: 'active',
  principalInvestigator: { reference: 'Practitioner/test-practitioner-id' },
  protocol: [{ reference: 'PlanDefinition/plan-1' }]
};

const mockPlanDefinitions: PlanDefinition[] = [
  {
    resourceType: 'PlanDefinition',
    id: 'plan-1',
    title: 'Batch 1',
    status: 'active',
    effectivePeriod: { start: '2026-01-01', end: '2026-12-31' },
    action: [
      { definitionCanonical: 'Questionnaire/phq9' },
      { definitionCanonical: 'Questionnaire/gad7' }
    ]
  }
];

const sharedPoolPlans: PlanDefinition[] = [
  {
    ...mockPlanDefinitions[0],
    id: 'plan-1',
    title: 'Batch 1'
  },
  {
    ...mockPlanDefinitions[0],
    id: 'plan-2',
    title: 'Batch 2',
    effectivePeriod: { start: '2026-09-01', end: '2026-12-31' }
  }
];

/** Points the mocked `useSearchParams` at a query string. */
function setSearch(search: string): void {
  vi.mocked(useSearchParams).mockReturnValue(
    new URLSearchParams(search) as unknown as ReturnType<typeof useSearchParams>
  );
}

describe('Edit form - questionnaire persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    setSearch('id=study-1&page=questionnaire');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('selectedIds derives from existing plan definitions on initial load', async () => {
    renderWithQuery(
      <EditResearchForm
        study={mockStudy}
        planDefinitions={mockPlanDefinitions}
      />
    );

    await waitFor(() => {
      expect(screen.getAllByText('PHQ-9').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Selected (2)')).toBeInTheDocument();
    expect(screen.getAllByText('PHQ-9').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('GAD-7').length).toBeGreaterThanOrEqual(1);
  });

  it('shows the deduped pool when two batches share phq9 and gad7', async () => {
    renderWithQuery(
      <EditResearchForm study={mockStudy} planDefinitions={sharedPoolPlans} />
    );

    await waitFor(() => {
      expect(screen.getAllByText('PHQ-9').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByText('Selected (2)')).toBeInTheDocument();
  });

  it('leaves a locked batch untouched when the step 2 selection changes', async () => {
    const user = userEvent.setup();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-06-15T12:00:00Z'));
    setSearch('id=study-1&page=questionnaire');

    const client = createQueryClient();
    const { rerender } = render(
      <QueryClientProvider client={client}>
        <EditResearchForm study={mockStudy} planDefinitions={sharedPoolPlans} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Selected (2)')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('combobox'));
    await waitFor(() => {
      expect(screen.getByText('WHO-5')).toBeInTheDocument();
    });
    await user.click(screen.getAllByText('WHO-5').at(-1) as HTMLElement);

    await waitFor(() => {
      expect(screen.getByText('Selected (3)')).toBeInTheDocument();
    });

    setSearch('id=study-1&page=batch');
    rerender(
      <QueryClientProvider client={client}>
        <EditResearchForm study={mockStudy} planDefinitions={sharedPoolPlans} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('PHQ-9, GAD-7')).toBeInTheDocument();
    });
    expect(screen.getByText('PHQ-9, GAD-7, WHO-5')).toBeInTheDocument();
  });

  it('invalidates researcher-dashboard cache after successful submission', async () => {
    const mockInvalidateQueries = vi.fn().mockResolvedValue(undefined);
    const mockQueryClient = {
      invalidateQueries: mockInvalidateQueries
    } as unknown as import('@tanstack/react-query').QueryClient;

    const mockPush = vi.fn();
    const mockReplace = vi.fn();

    const mockFormData = {
      title: 'Updated Study',
      description: 'Updated description',
      batches: [
        {
          startDate: '2026-01-01',
          endDate: '2026-12-31',
          questionnaireIds: ['phq9', 'gad7']
        }
      ]
    };

    await submitEditStudy({
      study: mockStudy,
      planIds: ['plan-1'],
      lockedBatchIndices: [],
      planDefinitions: mockPlanDefinitions,
      data: mockFormData,
      router: { push: mockPush, replace: mockReplace } as unknown as ReturnType<
        typeof import('next/navigation').useRouter
      >,
      queryClient: mockQueryClient
    });

    expect(mockInvalidateQueries).toHaveBeenCalledWith({
      queryKey: ['researcher-dashboard']
    });
    expect(mockPush).toHaveBeenCalledWith('/research');
  });
});
