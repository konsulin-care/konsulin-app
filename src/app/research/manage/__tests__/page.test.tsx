import { renderWithQuery } from '@/__tests__/react-test-utils';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { FhirExtensionUrls, FhirSystems } from '@/utils/fhir/extensions';
import { screen, waitFor } from '@testing-library/react';
import type { Extension } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ManagePage from '../page';

const {
  mockAuth,
  mockStudyId,
  mockPush,
  mockDashboard,
  mockDashboardArgs,
  mockRoles
} = vi.hoisted(() => ({
  mockAuth: {
    current: null as null | {
      state: { userInfo?: { fhirId?: string; role_name?: string } };
      isLoading: boolean;
    }
  },
  mockStudyId: { current: 'study-1' },
  mockPush: vi.fn(),
  mockDashboard: {
    current: { data: undefined as unknown, isLoading: false }
  },
  mockDashboardArgs: { current: [] as unknown[] },
  mockRoles: {
    current: [] as Array<{ id: string; organizationId?: string }>
  }
}));

vi.mock('@/context/auth/authContext', async () => {
  const { researcherAuthMock } =
    await import('@/__tests__/mocks/research-form');
  return {
    useAuth: () => mockAuth.current ?? researcherAuthMock.useAuth()
  };
});

vi.mock('next/navigation', async () => {
  const { researchRouterMock } =
    await import('@/__tests__/mocks/research-form');
  return {
    ...researchRouterMock,
    useRouter: () => ({ push: mockPush, replace: vi.fn() }),
    useSearchParams: () => ({ get: () => mockStudyId.current })
  };
});

vi.mock('@/services/api/researcher', () => ({
  useResearcherDashboard: (id?: string, options?: unknown) => {
    mockDashboardArgs.current = [id, options];
    return mockDashboard.current;
  }
}));

vi.mock('@/services/api/researcher-roles', () => ({
  useResearcherRoles: () => ({ data: mockRoles.current, isLoading: false })
}));

vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  return {
    AppBar: ({
      title,
      subtitle,
      parents
    }: {
      title?: string;
      subtitle?: string;
      parents?: readonly { label?: string; href: string }[];
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      />
    ),
    useNavTitle
  };
});

vi.mock('@/components/general/content-wraper', () => ({
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid='content-wrapper'>{children}</div>
  )
}));

vi.mock('../manage-study-view', () => ({
  default: ({
    study,
    recruitmentOrganizationId
  }: {
    study: ResearchStudyWithBatches;
    recruitmentOrganizationId?: string;
  }) => (
    <div
      data-testid='manage-study-view'
      data-recruitment-org={recruitmentOrganizationId}
    >
      {study.study.id}
    </div>
  )
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

/**
 * Builds an associatedParty extension referencing a collaborating org.
 *
 * @param organizationId - Raw Organization id.
 * @returns The associatedParty extension.
 */
function collaboratorExtension(organizationId: string): Extension {
  return {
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
      {
        url: 'party',
        valueReference: { reference: `Organization/${organizationId}` }
      }
    ]
  };
}

/**
 * Builds a dashboard study entry with the given id.
 *
 * @param id - FHIR id of the study.
 * @param collaborators - Raw ids of the collaborating organizations.
 * @returns The study entry fixture.
 */
function makeEntry(
  id: string,
  collaborators: string[] = []
): ResearchStudyWithBatches {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id,
      status: 'active',
      title: 'Sleep and Mood',
      ...(collaborators.length > 0
        ? { extension: collaborators.map(collaboratorExtension) }
        : {})
    },
    batches: [],
    currentBatch: null,
    daysRemaining: 0
  };
}

/** Researcher auth state with a stable fhirId. */
const RESEARCHER_AUTH = {
  state: {
    userInfo: { fhirId: 'test-practitioner-id', role_name: 'Researcher' }
  },
  isLoading: false
};

describe('Manage Page', () => {
  beforeEach(() => {
    mockAuth.current = RESEARCHER_AUTH;
    mockStudyId.current = 'study-1';
    mockPush.mockClear();
    mockRoles.current = [];
    mockDashboardArgs.current = [];
    mockDashboard.current = {
      data: { studies: [makeEntry('study-1'), makeEntry('study-2')] },
      isLoading: false
    };
  });

  it('requests the dashboard without the joined participant count', async () => {
    renderWithQuery(<ManagePage />);

    await screen.findByTestId('manage-study-view');

    expect(mockDashboardArgs.current[1]).toEqual({
      includeParticipantTotal: false
    });
  });

  it('redirects non-researchers to the home page', async () => {
    mockAuth.current = {
      state: { userInfo: { fhirId: 'p-1', role_name: 'Patient' } },
      isLoading: false
    };

    renderWithQuery(<ManagePage />);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith('/');
    });
  });

  it('renders ManageStudyView for the researcher study matching the id', async () => {
    mockStudyId.current = 'study-2';

    renderWithQuery(<ManagePage />);

    const view = await screen.findByTestId('manage-study-view');
    expect(view).toHaveTextContent('study-2');
  });

  it("passes the researcher's collaborating organization id down to the header", async () => {
    mockStudyId.current = 'study-2';
    mockRoles.current = [
      { id: 'role-1', organizationId: 'org-3' },
      { id: 'role-2', organizationId: 'org-4' }
    ];
    mockDashboard.current = {
      data: {
        studies: [makeEntry('study-1'), makeEntry('study-2', ['org-4'])]
      },
      isLoading: false
    };

    renderWithQuery(<ManagePage />);

    const view = await screen.findByTestId('manage-study-view');
    expect(view).toHaveAttribute('data-recruitment-org', 'org-4');
  });

  it('passes no title to the loading fallback bar and keeps the home parent', async () => {
    mockDashboard.current = { data: undefined, isLoading: true };

    renderWithQuery(<ManagePage />);

    const bar = await screen.findByTestId('app-bar');
    expect(bar).not.toHaveAttribute('data-title');
    expect(bar).toHaveAttribute(
      'data-parents',
      JSON.stringify([{ label: 'Home', href: '/' }])
    );
  });

  it('wraps the page body in the wide PageLayout with standard px-4 padding', async () => {
    renderWithQuery(<ManagePage />);

    await screen.findByTestId('manage-study-view');
    const container = screen.getByTestId('manage-container');
    expect(container.closest('[data-layout="wide"]')).not.toBeNull();
    expect(container.className).toContain('px-4');
    expect(container.className).not.toContain('max-w-6xl');
    expect(container.className).not.toContain('mx-auto');
  });

  it('keeps the wide layout and px-4 container across the loading, not-found and loaded states', async () => {
    mockDashboard.current = { data: undefined, isLoading: true };
    const { unmount } = renderWithQuery(<ManagePage />);
    expect(
      (await screen.findByTestId('manage-container')).closest(
        '[data-layout="wide"]'
      )
    ).not.toBeNull();
    expect(screen.getByTestId('manage-container').className).toContain('px-4');
    unmount();

    mockStudyId.current = 'missing-study';
    mockDashboard.current = {
      data: { studies: [makeEntry('study-1')] },
      isLoading: false
    };
    const notFound = renderWithQuery(<ManagePage />);
    expect(
      (await screen.findByTestId('manage-container')).closest(
        '[data-layout="wide"]'
      )
    ).not.toBeNull();
    expect(screen.getByTestId('manage-container').className).toContain('px-4');
    notFound.unmount();

    mockStudyId.current = 'study-1';
    renderWithQuery(<ManagePage />);
    expect(
      (await screen.findByTestId('manage-container')).closest(
        '[data-layout="wide"]'
      )
    ).not.toBeNull();
    expect(screen.getByTestId('manage-container').className).toContain('px-4');
  });

  it("shows 'Study not found.' when the id matches none of the researcher's studies", async () => {
    mockStudyId.current = 'missing-study';

    renderWithQuery(<ManagePage />);

    expect(await screen.findByText('Study not found.')).toBeInTheDocument();
    expect(screen.getByText('missing-study')).toBeInTheDocument();
    expect(screen.queryByTestId('manage-study-view')).toBeNull();
  });
});
