import type { FabAction } from '@/context/fabContext';
import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import { act, render, screen } from '@testing-library/react';
import type { Annotation } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ManageStudyView from '../manage-study-view';

const {
  mockDispatch,
  mockPush,
  mockUseManageStudyCounts,
  mockUseStudyParticipantCount,
  mockUseStudyResponseCount
} = vi.hoisted(() => ({
  mockDispatch: vi.fn(),
  mockPush: vi.fn(),
  mockUseManageStudyCounts: vi.fn(),
  mockUseStudyParticipantCount: vi.fn(),
  mockUseStudyResponseCount: vi.fn()
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/lib/locale', () => ({ useLocale: () => 'en' }));

vi.mock('@/hooks/useMediaQuery', () => ({
  useMediaQuery: () => false
}));

vi.mock('@/hooks/useShareStudy', () => ({
  useShareStudy: () => ({ handleShare: vi.fn() })
}));

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn() }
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
    PageHeading: ({ children }: { children: React.ReactNode }) => (
      <h1>{children}</h1>
    ),
    useNavTitle
  };
});

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({ state: { userInfo: { role_name: 'Researcher' } } })
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush })
}));

vi.mock('@/context/fabContext', () => ({
  useFab: () => ({
    dispatch: mockDispatch,
    state: { action: null, selection: null, menu: null, panelOpen: false }
  })
}));

vi.mock('@/services/api/research-counts', () => ({
  useManageStudyCounts: (
    studyId: string | undefined,
    batches: readonly { id: string; start: string }[],
    today: string
  ) => mockUseManageStudyCounts(studyId, batches, today),
  useStudyParticipantCount: (studyId?: string) =>
    mockUseStudyParticipantCount(studyId),
  useStudyResponseCount: (studyId?: string) =>
    mockUseStudyResponseCount(studyId)
}));

vi.mock('@/services/api/questionnaire-info', () => ({
  useQuestionnaireTitles: () => ({ data: new Map() })
}));

vi.mock('@/services/api/practitioner-photos', () => ({
  usePractitionerPhotos: () => ({ data: {} })
}));

vi.mock('next/image', async () => {
  const { createNextImageMock } = await import('@/__tests__/mocks/next-image');
  return createNextImageMock();
});

vi.mock('@/services/api/research-findings', () => {
  class TestStudyConflictError extends Error {}
  return {
    StudyConflictError: TestStudyConflictError,
    usePostFinding: () => ({ mutate: vi.fn(), isPending: false })
  };
});

const TODAY = '2026-02-10';

/** Builds a batch window fixture. */
function batch(id: string, start: string, end: string): ResearchBatch {
  return { id, start, end, questionnaireIds: ['phq2'] };
}

/**
 * Builds a study fixture with the given notes.
 *
 * @param notes - Findings stored on the study.
 * @returns The study fixture.
 */
function makeStudy(notes: Annotation[] = []): ResearchStudyWithBatches {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id: 'study-1',
      status: 'active',
      title: 'Sleep and Mood',
      sponsor: { display: 'Konsulin Lab' },
      note: notes
    },
    batches: [batch('batch-1', '2026-01-01', '2026-01-31')],
    currentBatch: null,
    daysRemaining: 0
  };
}

/** Returns the last dispatched SET_ACTION config. */
function lastActionConfig() {
  const actions = mockDispatch.mock.calls
    .map(([action]) => action as FabAction)
    .filter(
      (action): action is Extract<FabAction, { type: 'SET_ACTION' }> =>
        action.type === 'SET_ACTION'
    );
  return actions.at(-1)?.config ?? null;
}

describe('ManageStudyView', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockPush.mockClear();
    mockUseManageStudyCounts.mockReturnValue({
      participants: 12,
      responses: 10,
      batches: new Map([['batch-1', { responses: 7, completions: 4 }]]),
      isPending: false
    });
    mockUseStudyParticipantCount.mockReturnValue({ data: 12 });
    mockUseStudyResponseCount.mockReturnValue({ data: 10 });
  });

  it('renders the study title as a PageHeading h1 and keeps the sponsor subtitle on AppBar', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'Sleep and Mood' })
    ).toBeInTheDocument();

    const appBar = screen.getByTestId('app-bar');
    expect(appBar).not.toHaveAttribute('data-title');
    expect(appBar).toHaveAttribute('data-subtitle', 'Konsulin Lab');
    expect(JSON.parse(appBar.getAttribute('data-parents') ?? '[]')).toEqual([
      { label: 'Home', href: '/' }
    ]);
  });

  it('dispatches the update primary with an export secondary', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    const config = lastActionConfig();
    expect(config?.label).toBe('Update study');
    expect(config?.secondary).toHaveLength(1);
    expect(config?.secondary?.[0].label).toBe('Export data');

    act(() => {
      config?.onAction();
    });
    expect(mockPush).toHaveBeenCalledWith(
      '/research/edit?id=study-1&page=title'
    );
  });

  it('shows the coming-soon status when the export secondary runs', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    expect(screen.queryByRole('status')).not.toBeInTheDocument();

    const secondary = lastActionConfig()?.secondary?.[0];
    act(() => {
      secondary?.onAction();
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Export is coming soon.'
    );
  });

  it('renders no Post finding button and clears the action on unmount', () => {
    const { unmount } = render(
      <ManageStudyView study={makeStudy()} today={TODAY} />
    );

    expect(
      screen.queryByRole('button', { name: 'Post finding' })
    ).not.toBeInTheDocument();

    unmount();

    expect(mockDispatch).toHaveBeenLastCalledWith({
      type: 'SET_ACTION',
      config: null
    });
  });

  it('renders no finding drawer and no Write finding button', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    expect(screen.queryByTestId('finding-drawer')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Write finding' })
    ).not.toBeInTheDocument();
  });

  it('renders no overview, findings, share, edit or export cards', () => {
    render(<ManageStudyView study={makeStudy()} today={TODAY} />);

    for (const testId of [
      'overview-card',
      'findings-card',
      'share-card',
      'edit-card',
      'export-card'
    ]) {
      expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
    }
  });
});
