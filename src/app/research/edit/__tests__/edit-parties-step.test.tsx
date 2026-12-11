import { renderWithQuery } from '@/__tests__/react-test-utils';
import { screen, within } from '@testing-library/react';
import type { PlanDefinition, ResearchStudy } from 'fhir/r4';
import { useSearchParams } from 'next/navigation';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EditResearchForm from '../research-form';

vi.mock('@/i18n', async () =>
  (await import('@/__tests__/mocks/i18n-mock')).i18nMockFactory()
);

vi.mock('@/context/auth/authContext', async () => ({
  ...(await import('@/__tests__/mocks/research-form')).researcherAuthMock
}));

vi.mock('@/services/api', async () =>
  (await import('@/__tests__/mocks/research-form')).researchApiMockFactory()
);

vi.mock('next/navigation', async () => ({
  ...(await import('@/__tests__/mocks/research-form')).researchRouterMock,
  usePathname: () => '/research/edit',
  useSearchParams: vi.fn()
}));

const study: ResearchStudy = {
  resourceType: 'ResearchStudy',
  id: 'study-1',
  title: 'Sleep Study',
  description: 'A study about sleep',
  status: 'active'
};

const planDefinitions: PlanDefinition[] = [
  {
    resourceType: 'PlanDefinition',
    id: 'plan-1',
    status: 'active',
    effectivePeriod: { start: '2026-01-01', end: '2026-12-31' },
    action: [{ definitionCanonical: 'Questionnaire/phq9' }]
  }
];

/** Point the mocked `useSearchParams` at one edit page. */
function setPage(page: string): void {
  vi.mocked(useSearchParams).mockReturnValue(
    new URLSearchParams(`id=study-1&page=${page}`) as unknown as ReturnType<
      typeof useSearchParams
    >
  );
}

/** Render the edit form on the requested page. */
function renderPage(page: string): void {
  setPage(page);
  renderWithQuery(
    <EditResearchForm study={study} planDefinitions={planDefinitions} />
  );
}

describe('EditResearchForm - study party fields placement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  it('renders the party fields inside the Team section of the title page', () => {
    renderPage('title');

    const teamHeading = screen.getByRole('heading', { name: 'Team' });
    const teamSection = teamHeading.closest('.bg-card');
    expect(teamSection).not.toBeNull();

    const team = within(teamSection as HTMLElement);
    expect(team.getByText('Principal investigator')).toBeInTheDocument();
    expect(
      team.getByRole('combobox', { name: 'Sponsor organization' })
    ).toBeInTheDocument();
  });

  it('does not render the party fields on the questionnaire page', () => {
    renderPage('questionnaire');

    expect(screen.queryByText('Principal investigator')).toBeNull();
    expect(
      screen.queryByRole('combobox', { name: 'Sponsor organization' })
    ).toBeNull();
  });

  it('does not render the party fields on the batch page', () => {
    renderPage('batch');

    expect(screen.queryByText('Principal investigator')).toBeNull();
    expect(
      screen.queryByRole('combobox', { name: 'Sponsor organization' })
    ).toBeNull();
  });
});
