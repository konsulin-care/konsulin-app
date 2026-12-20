/* eslint-disable max-lines */
import { act, render, screen, within } from '@testing-library/react';
import type { QuestionnaireResponse } from 'fhir/r4';
import type { Dispatch, ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const base = createUseTranslationsMock();
  return {
    useTranslations: (namespace?: string) => {
      const t = base(namespace);
      return (key: string, values?: Record<string, string | number>) =>
        key === 'subtitle_batches'
          ? `${values?.count ?? 0} batches`
          : t(key, values);
    }
  };
});

import type { FabAction } from '@/context/fabContext';
import type { QuestionnaireInfo } from '@/services/api/questionnaire-info';
import type {
  ResearchBatch,
  ResearchProgress,
  StudyProgress
} from '@/utils/fhir/research';

interface AuthState {
  state: { isAuthenticated: boolean; userInfo: { fhirId?: string } };
  isLoading: boolean;
}
type ProgressResult = { data?: ResearchProgress; isLoading: boolean };
type TitlesResult = {
  data: ReadonlyMap<string, QuestionnaireInfo>;
  isPending: boolean;
};
type ResponsesResult = {
  data: QuestionnaireResponse[];
  isLoading: boolean;
};

const {
  expiry,
  mockSearchParams,
  mockUseAuth,
  mockUseResearchProgress,
  mockUseQuestionnaireTitles,
  mockUseReportResponses,
  mockFabDispatch,
  mockPush,
  mockReplace
} = vi.hoisted(() => ({
  expiry: { value: 0 },
  mockSearchParams: new URLSearchParams(),
  mockUseAuth: vi.fn<() => AuthState>(),
  mockUseResearchProgress: vi.fn<() => ProgressResult>(),
  mockUseQuestionnaireTitles: vi.fn<() => TitlesResult>(),
  mockUseReportResponses: vi.fn<() => ResponsesResult>(),
  mockFabDispatch: vi.fn<Dispatch<FabAction>>(),
  mockPush: vi.fn(),
  mockReplace: vi.fn()
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush, replace: mockReplace }),
  useSearchParams: () => mockSearchParams
}));

vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => mockUseAuth()
}));

vi.mock('@/context/fabContext', () => ({
  useFab: () => ({ state: {}, dispatch: mockFabDispatch })
}));

vi.mock('@/services/anonymous-session', () => ({
  readAnonymousSessionExpiry: () => expiry.value
}));

vi.mock('@/services/api/research', () => ({
  useResearchProgress: () => mockUseResearchProgress()
}));

vi.mock('@/services/api/questionnaire-info', () => ({
  EMPTY_QUESTIONNAIRE_INFO_MAP: new Map(),
  useQuestionnaireTitles: () => mockUseQuestionnaireTitles()
}));

vi.mock('@/services/api/research-counts', () => ({
  COMPLETION_COUNT_FLOOR: 5,
  useStudyParticipantCount: () => ({ data: undefined, isError: false })
}));

vi.mock('@/services/api/report', () => ({
  useReportResponses: () => mockUseReportResponses()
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
      parents?: unknown[];
    }) => (
      <header
        data-testid='app-bar'
        data-title={title}
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      />
    ),
    PageHeading: ({
      children,
      className
    }: {
      children: ReactNode;
      className?: string;
    }) => <h1 className={className}>{children}</h1>,
    useNavTitle
  };
});

import ReportView from '../report-view';

const BATCH_1: ResearchBatch = {
  id: 'b1',
  start: '2026-08-01',
  end: '2026-08-31',
  questionnaireIds: ['phq2', 'ocean']
};
const BATCH_2: ResearchBatch = {
  id: 'b2',
  start: '2026-09-01',
  end: '2026-09-30',
  questionnaireIds: ['phq2']
};

const TITLE_MAP: ReadonlyMap<string, QuestionnaireInfo> = new Map([
  ['phq2', { title: 'PHQ-2', durationMinutes: 8 }],
  ['ocean', { title: 'Big Five Inventory', durationMinutes: 15 }],
  ['gad7', { title: 'GAD-7', durationMinutes: 5 }],
  ['who5', { title: 'WHO-5', durationMinutes: 4 }]
]);

/** Builds a completed response with one score dimension per entry. */
function makeQr(
  id: string,
  questionnaire: string,
  authored: string,
  dims: Array<{ name: string; raw: number }>,
  ref: number
): QuestionnaireResponse {
  const items = [
    { linkId: 'reference', answer: [{ valueInteger: ref }] },
    ...dims.map(({ name, raw }) => ({
      linkId: name.toLowerCase(),
      text: name,
      answer: [{ valueInteger: raw }]
    }))
  ];
  return {
    resourceType: 'QuestionnaireResponse',
    id,
    questionnaire: `Questionnaire/${questionnaire}`,
    status: 'completed',
    authored,
    item: [
      {
        linkId: 'interpretation',
        item: [{ linkId: 'score-dimension', item: items }]
      }
    ]
  };
}

const PHQ2_AUG = makeQr(
  'r1',
  'phq2',
  '2026-08-15T10:00:00Z',
  [{ name: 'Total', raw: 5 }],
  6
);
const OCEAN_AUG = makeQr(
  'r2',
  'ocean',
  '2026-08-16T10:00:00Z',
  [
    { name: 'Openness', raw: 22 },
    { name: 'Conscientiousness', raw: 17 },
    { name: 'Extroversion', raw: 26 },
    { name: 'Agreeableness', raw: 20 },
    { name: 'Neuroticism', raw: 24 }
  ],
  40
);
const PHQ2_SEP = makeQr(
  'r3',
  'phq2',
  '2026-09-10T10:00:00Z',
  [{ name: 'Total', raw: 3 }],
  6
);

/** StudyProgress fixture: two batches with PHQ-2 repeated. */
function makeStudy(overrides: Partial<StudyProgress> = {}): StudyProgress {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id: 'research',
      status: 'active',
      title: 'Mental Health Survey',
      description: 'A longitudinal survey.'
    },
    batches: [BATCH_1, BATCH_2],
    currentBatch: BATCH_2,
    completedCount: 1,
    totalCount: 1,
    isComplete: true,
    firstUncompletedQuestionnaireId: null,
    completedQuestionnaireIds: ['phq2'],
    history: [
      {
        batchId: 'b1',
        start: '2026-08-01',
        end: '2026-08-31',
        participated: true
      },
      {
        batchId: 'b2',
        start: '2026-09-01',
        end: '2026-09-30',
        participated: true
      }
    ],
    ...overrides
  };
}

/** Default: authenticated patient with full two-batch participation. */
function seedDefaultMocks() {
  mockSearchParams.set('id', 'research');
  mockUseAuth.mockReturnValue({
    state: { isAuthenticated: true, userInfo: { fhirId: 'pat-1' } },
    isLoading: false
  });
  mockUseResearchProgress.mockReturnValue({
    data: {
      studies: [makeStudy()],
      cumulativeResponses: 3,
      completedQuestionnaireIds: [],
      consentedStudyIds: []
    },
    isLoading: false
  });
  mockUseQuestionnaireTitles.mockReturnValue({
    data: TITLE_MAP,
    isPending: false
  });
  mockUseReportResponses.mockReturnValue({
    data: [PHQ2_AUG, OCEAN_AUG, PHQ2_SEP],
    isLoading: false
  });
}

/** Seeds an unauthenticated guest with a full participation fixture. */
function seedGuestMocks() {
  mockUseAuth.mockReturnValue({
    state: { isAuthenticated: false, userInfo: {} },
    isLoading: false
  });
}

/** Finds the FAB action registered with the given label, if any. */
function findActionByLabel(
  calls: readonly unknown[][],
  label: string
): Extract<FabAction, { type: 'SET_ACTION' }> | undefined {
  return calls.find(([action]) => {
    const fabAction = action as FabAction;
    return fabAction.type === 'SET_ACTION' && fabAction.config?.label === label;
  })?.[0] as Extract<FabAction, { type: 'SET_ACTION' }> | undefined;
}

describe('ReportView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams.delete('id');
    mockSearchParams.delete('completed');
    expiry.value = Date.now() + 3_600_000;
    seedDefaultMocks();
  });

  it('renders inside the wide layout shell', () => {
    const { container } = render(<ReportView />);
    expect(container.querySelector('[data-layout="wide"]')).not.toBeNull();
    expect(screen.getByTestId('report-content')).toHaveClass('lg:grid-cols-3');
  });

  it('puts the trail and the guest save countdown in the side column', async () => {
    seedGuestMocks();
    const { container } = render(<ReportView />);

    const aside = container.querySelector('aside');
    expect(aside).not.toBeNull();
    expect(
      within(aside as HTMLElement).getByTestId('report-trail')
    ).toBeVisible();
    expect(
      within(aside as HTMLElement).getByTestId('report-save-card')
    ).toBeVisible();
    expect(
      await within(aside as HTMLElement).findByTestId('report-save-countdown')
    ).toBeInTheDocument();
  });

  it('hides the save card for patients', () => {
    render(<ReportView />);
    expect(screen.queryByTestId('report-save-card')).toBeNull();
  });

  it('guards leaving the report for guests but not for patients', () => {
    const anchor = document.createElement('a');
    anchor.setAttribute('href', '/studies');
    document.body.appendChild(anchor);
    /** Clicks the appended anchor outside the report's own markup. */
    const clickAway = (): void => {
      act(() => {
        anchor.dispatchEvent(
          new MouseEvent('click', { bubbles: true, cancelable: true })
        );
      });
    };

    const patient = render(<ReportView />);
    clickAway();
    expect(screen.queryByRole('dialog')).toBeNull();
    patient.unmount();

    seedGuestMocks();
    render(<ReportView />);
    clickAway();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    anchor.remove();
  });

  it('renders one result card per questionnaire and no batch sections', () => {
    render(<ReportView />);

    const cards = screen.getAllByTestId('report-result-card');
    expect(
      cards.map(card => card.getAttribute('data-questionnaire-id'))
    ).toEqual(['phq2', 'ocean']);
    expect(screen.queryAllByTestId('report-batch-section')).toHaveLength(0);
    expect(screen.queryByText('Thank you.')).toBeNull();
  });

  it('shows the jump chips for two or more questionnaires', () => {
    render(<ReportView />);
    const chips = screen.getByTestId('report-jump-chips');
    expect(within(chips).getAllByRole('link')).toHaveLength(2);
  });

  it('passes no app bar title and shows studies and study parents', () => {
    render(<ReportView />);
    const appBar = screen.getByTestId('app-bar');
    expect(appBar).not.toHaveAttribute('data-title');
    expect(JSON.parse(appBar.getAttribute('data-parents') ?? '[]')).toEqual([
      { label: 'Browse studies', href: '/studies' },
      { label: 'Mental Health Survey', href: '/study?id=research' }
    ]);
  });

  it('shows only the studies parent without a study id', () => {
    mockSearchParams.delete('id');
    render(<ReportView />);
    const appBar = screen.getByTestId('app-bar');
    expect(JSON.parse(appBar.getAttribute('data-parents') ?? '[]')).toEqual([
      { label: 'Browse studies', href: '/studies' }
    ]);
  });

  it('subtitles itself with the report title and batch count when batches are loaded', () => {
    render(<ReportView />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute(
      'data-subtitle',
      'Research Report · 2 batches'
    );
  });

  it('omits the subtitle when the study has no batches', () => {
    mockUseResearchProgress.mockReturnValue({
      data: {
        studies: [makeStudy({ batches: [], history: [] })],
        cumulativeResponses: 3,
        completedQuestionnaireIds: [],
        consentedStudyIds: []
      },
      isLoading: false
    });
    render(<ReportView />);
    expect(screen.getByTestId('app-bar')).toHaveAttribute('data-subtitle', '');
  });

  it('labels a single-response repeated instrument with its comparison batch', () => {
    mockUseReportResponses.mockReturnValue({
      data: [PHQ2_AUG, OCEAN_AUG],
      isLoading: false
    });
    render(<ReportView />);

    const card = screen
      .getAllByTestId('report-result-card')
      .find(item => item.getAttribute('data-questionnaire-id') === 'phq2');
    expect(card).toBeDefined();
    expect(
      within(card as HTMLElement).getByTestId('report-baseline-chip')
    ).toHaveTextContent('Baseline · compared in Batch 2 (Sep)');
  });

  it('renders the disclaimer as a plain footnote', () => {
    render(<ReportView />);
    expect(screen.getByTestId('report-disclaimer')).toHaveClass(
      'text-muted-foreground'
    );
  });

  it('omits a questionnaire no batch deploys in its authored window', () => {
    const gadSep = makeQr(
      'other-study-gad',
      'gad7',
      '2026-09-15T10:00:00Z',
      [{ name: 'Total', raw: 8 }],
      10
    );
    mockUseReportResponses.mockReturnValue({
      data: [PHQ2_AUG, OCEAN_AUG, PHQ2_SEP, gadSep],
      isLoading: false
    });
    render(<ReportView />);

    const cardIds = screen
      .getAllByTestId('report-result-card')
      .map(card => card.getAttribute('data-questionnaire-id'));
    expect(cardIds).not.toContain('gad7');
    const chips = screen.getByTestId('report-jump-chips');
    expect(within(chips).queryByText('GAD-7')).toBeNull();
  });

  it('renders a questionnaire shared by overlapping batches of two studies in both reports', () => {
    const batch2: ResearchBatch = {
      id: 'c1',
      start: '2026-08-01',
      end: '2026-08-31',
      questionnaireIds: ['phq2', 'who5']
    };
    const secondStudy = makeStudy({
      study: {
        resourceType: 'ResearchStudy',
        id: 'study-2',
        status: 'active',
        title: 'Second Study'
      },
      batches: [batch2],
      currentBatch: batch2
    });
    const whoAug = makeQr(
      'who-aug',
      'who5',
      '2026-08-17T10:00:00Z',
      [{ name: 'Total', raw: 60 }],
      50
    );
    mockUseResearchProgress.mockReturnValue({
      data: {
        studies: [makeStudy(), secondStudy],
        cumulativeResponses: 3,
        completedQuestionnaireIds: [],
        consentedStudyIds: []
      },
      isLoading: false
    });
    mockUseReportResponses.mockReturnValue({
      data: [PHQ2_AUG, OCEAN_AUG, whoAug],
      isLoading: false
    });

    const first = render(<ReportView />);
    const firstIds = screen
      .getAllByTestId('report-result-card')
      .map(card => card.getAttribute('data-questionnaire-id'));
    expect(firstIds).toEqual(['phq2', 'ocean']);
    first.unmount();

    mockSearchParams.set('id', 'study-2');
    render(<ReportView />);
    const secondIds = screen
      .getAllByTestId('report-result-card')
      .map(card => card.getAttribute('data-questionnaire-id'));
    expect(secondIds).toEqual(['phq2', 'who5']);
  });

  it('shows the no-assessments empty state when no response matches a batch', () => {
    const gadJul = makeQr(
      'unmatched-gad',
      'gad7',
      '2026-07-15T10:00:00Z',
      [{ name: 'Total', raw: 8 }],
      10
    );
    mockUseReportResponses.mockReturnValue({
      data: [gadJul],
      isLoading: false
    });
    render(<ReportView />);

    expect(
      screen.getByTestId('report-empty-no-assessments')
    ).toBeInTheDocument();
  });

  it('deduplicates multiple responses for the same questionnaire', () => {
    const phq2Aug1 = makeQr(
      'dup-1',
      'phq2',
      '2026-08-10T10:00:00Z',
      [{ name: 'Total', raw: 4 }],
      6
    );
    const phq2Aug2 = makeQr(
      'dup-2',
      'phq2',
      '2026-08-20T10:00:00Z',
      [{ name: 'Total', raw: 5 }],
      6
    );
    mockUseReportResponses.mockReturnValue({
      data: [phq2Aug1, phq2Aug2, PHQ2_SEP],
      isLoading: false
    });
    render(<ReportView />);

    const cards = screen
      .getAllByTestId('report-result-card')
      .filter(card => card.getAttribute('data-questionnaire-id') === 'phq2');
    expect(cards).toHaveLength(1);
  });

  it("offers guests the claim nudge through ReportFab's guest branch", () => {
    seedGuestMocks();
    render(<ReportView />);

    const claimAction = findActionByLabel(
      mockFabDispatch.mock.calls,
      'Save report'
    );
    expect(claimAction).toBeDefined();
    expect(claimAction?.config.variant).toBe('primary');
  });

  it('routes the claim FAB back to the report after auth', () => {
    seedGuestMocks();
    render(<ReportView />);

    const claimAction = findActionByLabel(
      mockFabDispatch.mock.calls,
      'Save report'
    );
    // skipcq: JS-0098 - invoke claim action in test without awaiting
    void claimAction?.config.onAction();
    expect(mockPush).toHaveBeenCalledWith(
      '/auth?redirectToPath=/report?id=research'
    );
  });

  it("offers patients the 'Continue' action for an open incomplete batch", () => {
    mockUseResearchProgress.mockReturnValue({
      data: {
        studies: [
          makeStudy({
            currentBatch: BATCH_1,
            firstUncompletedQuestionnaireId: 'phq2'
          })
        ],
        cumulativeResponses: 3,
        completedQuestionnaireIds: [],
        consentedStudyIds: []
      },
      isLoading: false
    });
    render(<ReportView />);

    const action = findActionByLabel(mockFabDispatch.mock.calls, 'Continue');
    expect(action).toBeDefined();
    expect(
      findActionByLabel(mockFabDispatch.mock.calls, 'Save report')
    ).toBeUndefined();
  });

  it('dispatches SET_ACTION with a null config when the page unmounts', () => {
    const { unmount } = render(<ReportView />);
    mockFabDispatch.mockClear();
    unmount();
    expect(mockFabDispatch).toHaveBeenCalledWith({
      type: 'SET_ACTION',
      config: null
    });
  });

  it('does not offer the claim FAB to authenticated users', () => {
    render(<ReportView />);
    expect(
      findActionByLabel(mockFabDispatch.mock.calls, 'Save report')
    ).toBeUndefined();
  });

  it('strips the completed flag after latching the thanks line', () => {
    mockSearchParams.set('completed', '1');
    mockUseResearchProgress.mockReturnValue({
      data: undefined,
      isLoading: true
    });
    const { rerender } = render(<ReportView />);
    expect(mockReplace).toHaveBeenCalledWith('/report?id=research');

    mockSearchParams.delete('completed');
    seedDefaultMocks();
    rerender(<ReportView />);
    expect(screen.getByTestId('report-thanks')).toBeInTheDocument();
  });

  it('renders the study title as the PageHeading h1 linking to the study and never redirects without the flag', () => {
    render(<ReportView />);
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveTextContent('Mental Health Survey');
    expect(within(heading).getByRole('link')).toHaveAttribute(
      'href',
      '/study?id=research'
    );
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
