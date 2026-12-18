import { renderWithQuery } from '@/__tests__/react-test-utils';
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import EditPage from '../page';
import { isStudyPrincipalInvestigator } from '../pi-guard';

const mocks = vi.hoisted(() => ({
  roles: [{ id: 'role-1' }] as Array<{ id: string }>
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn()
  }),
  useSearchParams: () => ({
    get: (key: string) => (key === 'id' ? 'study-1' : null)
  })
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({
    state: {
      userInfo: {
        fhirId: 'test-practitioner-id',
        role_name: 'Researcher'
      }
    },
    isLoading: false
  })
}));

vi.mock('@/services/api/researcher-roles', () => ({
  useResearcherRoles: () => ({
    data: mocks.roles,
    isLoading: false
  })
}));

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  return {
    AppBar: ({
      title,
      subtitle,
      parents
    }: {
      title: string;
      subtitle?: string;
      parents?: unknown[];
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      />
    ),
    PageHeading: ({ children }: { children: React.ReactNode }) => (
      <h1>{children}</h1>
    ),
    useNavTitle
  };
});

vi.mock('@/components/general/content-wraper', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid='content-wrapper'>{children}</div>
  )
}));

vi.mock('../research-form', () => ({
  default: () => <div data-testid='edit-research-form'>EditResearchForm</div>
}));

vi.mock('@/services/api', () => ({
  getAPI: () =>
    Promise.resolve({
      get: vi.fn().mockResolvedValue({
        data: {
          resourceType: 'ResearchStudy',
          id: 'study-1',
          title: 'Test Study',
          description: 'A test study',
          status: 'active',
          principalInvestigator: { reference: 'PractitionerRole/role-1' },
          protocol: [{ reference: 'PlanDefinition/plan-1' }]
        }
      })
    })
}));

describe('isStudyPrincipalInvestigator', () => {
  const study = {
    principalInvestigator: { reference: 'PractitionerRole/role-1' }
  };

  it('accepts a PI matching one of the role ids', () => {
    expect(
      isStudyPrincipalInvestigator(
        study,
        ['role-2', 'role-1'],
        'practitioner-1'
      )
    ).toBe(true);
  });

  it('accepts a legacy practitioner reference', () => {
    expect(
      isStudyPrincipalInvestigator(
        { principalInvestigator: { reference: 'Practitioner/practitioner-1' } },
        ['role-1'],
        'practitioner-1'
      )
    ).toBe(true);
  });

  it('rejects a researcher who is not the PI', () => {
    expect(
      isStudyPrincipalInvestigator(study, ['role-2'], 'practitioner-2')
    ).toBe(false);
    expect(isStudyPrincipalInvestigator(null, ['role-1'])).toBe(false);
  });
});

describe('Edit Page', () => {
  beforeEach(() => {
    mocks.roles = [{ id: 'role-1' }];
  });

  it('renders page header and edit form for researcher', async () => {
    renderWithQuery(<EditPage />);

    await screen.findByTestId('edit-research-form');

    expect(
      screen.getByRole('heading', { level: 1, name: 'Edit study' })
    ).toBeInTheDocument();
    const appBar = screen.getByTestId('app-bar');
    expect(appBar).not.toHaveAttribute('data-title');
    expect(appBar).toHaveAttribute('data-subtitle', 'Step 1 of 4');
    expect(JSON.parse(appBar.getAttribute('data-parents') ?? '[]')).toEqual([
      { label: 'Home', href: '/' },
      { label: 'Test Study', href: '/research/manage?id=study-1' }
    ]);
    expect(screen.getByTestId('edit-research-form')).toBeInTheDocument();
    expect(
      screen.getByTestId('edit-research-form').closest('[data-layout]')
    ).toHaveAttribute('data-layout', 'wide');
  });

  it('renders the not-allowed message and no form for a non-PI researcher', async () => {
    mocks.roles = [{ id: 'role-2' }];
    renderWithQuery(<EditPage />);

    await screen.findByTestId('not-principal-investigator');

    expect(screen.getByTestId('not-principal-investigator')).toHaveTextContent(
      'Only the principal investigator can edit this study.'
    );
    expect(screen.queryByTestId('edit-research-form')).not.toBeInTheDocument();
  });
});
