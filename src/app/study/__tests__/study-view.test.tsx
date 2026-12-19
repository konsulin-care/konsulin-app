import type { ActionConfig } from '@/components/fab/types';
import type { FabAction } from '@/context/fabContext';
import { setStudyCollaborators } from '@/utils/fhir/study-collaborators';
import { setEthicsStatus } from '@/utils/fhir/study-metadata';
import { formatBatchDate } from '@/utils/format-batch-date';
import { RECRUITMENT_STORAGE_PREFIX } from '@/utils/research-recruitment';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ResearchStudy } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudyRoute from '../page';
import StudyView from '../study-view';

const push = vi.fn();
const dispatch = vi.fn();
let search = 'id=s1';
let studyResult: { data: unknown; isLoading: boolean; isError: boolean };
let progressResult: { data: unknown };
let hasDraft = false;
let userInfo: Record<string, unknown> = {};

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});
vi.mock('@/components/app-bar', async () => {
  const { useNavTitle } = await import('@/components/app-bar/nav-title');
  const { PageHeading } = await import('@/components/app-bar/page-heading');
  const { BackControl } = await import('@/components/app-bar/parent-link');
  return {
    AppBar: ({
      subtitle,
      parents,
      backBehavior
    }: {
      subtitle?: string;
      parents?: Array<{ label: string; href: string }>;
      backBehavior?: 'history' | 'up';
    }) => (
      <header
        data-testid='app-bar'
        data-subtitle={subtitle ?? ''}
        data-parents={JSON.stringify(parents ?? [])}
      >
        <BackControl parents={parents} backBehavior={backBehavior} />
      </header>
    ),
    PageHeading,
    useNavTitle
  };
});
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, back: vi.fn() }),
  usePathname: () => '/study',
  useSearchParams: () => new URLSearchParams(search)
}));
vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({ state: { userInfo }, dispatch: vi.fn() })
}));
vi.mock('@/context/fabContext', () => ({
  useFab: () => ({ state: {}, dispatch })
}));
vi.mock('@/components/general/runtime-config-provider', () => ({
  useRuntimeConfig: () => ({ konsulinOrganizationId: '' })
}));
vi.mock('@/hooks/useReferralWrite', () => ({ useReferralWrite: vi.fn() }));
vi.mock('@/hooks/useAssessmentDraft', () => ({
  useHasAssessmentDraft: () => hasDraft
}));
vi.mock('@/services/api/research', () => ({
  useResearchProgress: () => progressResult,
  useConsentToStudy: () => ({ mutate: vi.fn() })
}));
vi.mock('@/services/api/research-study', () => ({
  useStudyById: () => studyResult
}));
vi.mock('@/services/api/questionnaire-info', () => ({
  useQuestionnaireTitles: () => ({
    data: new Map([['q1', { title: 'PHQ-2', durationMinutes: 5 }]])
  })
}));
vi.mock('@/services/api/study-parties', () => ({
  useStudyCollaboratorNames: () => ({
    data: [
      {
        reference: 'Organization/org-2',
        kind: 'organization',
        name: 'Beta Lab'
      }
    ]
  })
}));
vi.mock('@/app/research/collective-goal', () => ({
  CollectiveGoal: () => <div data-testid='collective-goal' />
}));
vi.mock('../../research/consent-drawer', () => ({
  default: ({ open, onAgree }: { open: boolean; onAgree: () => void }) =>
    open ? (
      <button type='button' onClick={onAgree}>
        agree-drawer
      </button>
    ) : null
}));

const CURRENT_BATCH = {
  id: 'b1',
  start: '2026-01-01',
  end: '2026-01-31',
  questionnaireIds: ['q1']
};

/** Builds a minimal study progress fixture. */
function makeProgress(
  overrides: Record<string, unknown> = {}
): Record<string, unknown> {
  return {
    study: { resourceType: 'ResearchStudy', id: 's1', status: 'active' },
    batches: [],
    currentBatch: null,
    completedCount: 0,
    totalCount: 1,
    isComplete: false,
    firstUncompletedQuestionnaireId: 'q1',
    completedQuestionnaireIds: [],
    history: [],
    ...overrides
  };
}

/** Builds a research progress payload that resolves study s1. */
function withProgressStudy(study: Record<string, unknown>) {
  return { data: { studies: [study] } };
}

/** Builds a minimal ResearchStudy fixture. */
function makeStudy(overrides: Partial<ResearchStudy> = {}): ResearchStudy {
  return {
    resourceType: 'ResearchStudy',
    id: 's1',
    status: 'active',
    ...overrides
  };
}

/** Marks study s1 as consented for the current test. */
function consent(): void {
  window.localStorage.setItem('konsulin_consent_s1', '1');
}

/** Sets the loaded study result for the current test. */
function setStudyData(
  data: unknown,
  overrides: Partial<typeof studyResult> = {}
): void {
  studyResult = { data, isLoading: false, isError: false, ...overrides };
}

/** Sets a progress payload that resolves study s1. */
function setProgressStudy(overrides: Record<string, unknown> = {}): void {
  progressResult = withProgressStudy(makeProgress(overrides));
}

/** Reads the stored recruitment org for study s1. */
function storedOrg(): string | null {
  return window.localStorage.getItem(`${RECRUITMENT_STORAGE_PREFIX}s1`);
}

/** Returns the last non-null action config dispatched to the FAB. */
function lastAction(): ActionConfig | undefined {
  const sent = dispatch.mock.calls
    .map(([action]) => action as FabAction)
    .filter(
      (action): action is Extract<FabAction, { type: 'SET_ACTION' }> =>
        action.type === 'SET_ACTION'
    )
    .map(action => action.config)
    .filter((config): config is ActionConfig => config !== null);
  return sent.at(-1);
}

describe('StudyView', () => {
  beforeEach(() => {
    push.mockClear();
    dispatch.mockClear();
    search = 'id=s1';
    window.localStorage.clear();
    sessionStorage.clear();
    hasDraft = false;
    userInfo = {};
    window.history.pushState({}, '', '/study?id=s1');
    setStudyData(makeProgress());
    progressResult = { data: undefined };
  });

  it('renders the not-found state for an unknown id', () => {
    setStudyData(null);
    render(<StudyView />);
    expect(screen.getByText('See open studies')).toBeInTheDocument();
  });

  it('dispatches Take part with a Share secondary for an open study', () => {
    render(<StudyView />);
    const action = lastAction();
    expect(action?.label).toBe('Take part');
    expect(action?.secondary).toHaveLength(1);
    expect(action?.secondary?.[0].label).toBe('Share this study');
  });

  it('starts participation from the FAB and navigates on agree', () => {
    render(<StudyView />);
    act(() => {
      lastAction()?.onAction();
    });
    fireEvent.click(screen.getByText('agree-drawer'));
    expect(push).toHaveBeenCalledWith('/assessments?id=q1&study=s1');
  });

  it('dispatches Start with a Share secondary for a consented viewer', () => {
    consent();
    setProgressStudy({ currentBatch: CURRENT_BATCH });
    render(<StudyView />);
    const action = lastAction();
    expect(action?.label).toBe('Start');
    expect(action?.disabled).toBeFalsy();
    expect(action?.secondary?.[0].label).toBe('Share this study');
  });

  it('disables Start until research progress resolves for a consented viewer', () => {
    consent();
    progressResult = { data: undefined };
    render(<StudyView />);
    const action = lastAction();
    expect(action?.label).toBe('Start');
    expect(action?.disabled).toBe(true);
    expect(action?.secondary?.[0].label).toBe('Share this study');
  });

  it('dispatches Continue to the first uncompleted questionnaire when the batch is partially done', () => {
    consent();
    setProgressStudy({
      currentBatch: { ...CURRENT_BATCH, questionnaireIds: ['phq2', 'gad7'] },
      completedCount: 1,
      totalCount: 2,
      firstUncompletedQuestionnaireId: 'gad7',
      completedQuestionnaireIds: ['phq2']
    });
    render(<StudyView />);
    const action = lastAction();
    expect(action?.label).toBe('Continue');
    expect(action?.secondary?.[0].label).toBe('Share this study');
    act(() => {
      action?.onAction();
    });
    expect(push).toHaveBeenCalledWith('/assessments?id=gad7&study=s1');
  });

  it('dispatches Continue when a local draft exists for the first uncompleted questionnaire', () => {
    consent();
    hasDraft = true;
    setProgressStudy({ currentBatch: CURRENT_BATCH });
    render(<StudyView />);
    expect(lastAction()?.label).toBe('Continue');
  });

  it('dispatches See your report and shows the report link when the batch is complete', () => {
    consent();
    setProgressStudy({
      currentBatch: CURRENT_BATCH,
      completedCount: 1,
      isComplete: true,
      firstUncompletedQuestionnaireId: null,
      completedQuestionnaireIds: ['q1']
    });
    render(<StudyView />);
    const action = lastAction();
    expect(action?.label).toBe('See your report');
    expect(action?.secondary?.[0].label).toBe('Share this study');
    expect(
      screen.getByRole('link', { name: 'See your report' })
    ).toHaveAttribute('href', '/report?id=s1');
    act(() => {
      action?.onAction();
    });
    expect(push).toHaveBeenCalledWith('/report?id=s1');
  });

  it('dispatches Share as the only primary for a closed study', () => {
    setStudyData({
      ...makeProgress(),
      study: { resourceType: 'ResearchStudy', id: 's1', status: 'closed' }
    });
    render(<StudyView />);
    const action = lastAction();
    expect(action?.label).toBe('Share this study');
    expect(action?.secondary).toBeUndefined();
  });

  it('stores the org query parameter when it matches the study sponsor', () => {
    search = 'id=s1&org=org-1';
    window.history.pushState({}, '', '/study?id=s1&org=org-1');
    setStudyData(
      makeProgress({
        study: makeStudy({ sponsor: { reference: 'Organization/org-1' } })
      })
    );
    render(<StudyView />);
    expect(storedOrg()).toBe('org-1');
  });

  it('stores the org query parameter when it matches a collaborating organization', () => {
    search = 'id=s1&org=org-2';
    window.history.pushState({}, '', '/study?id=s1&org=org-2');
    const study = setStudyCollaborators(makeStudy(), [
      { reference: 'Organization/org-2' }
    ]);
    setStudyData(makeProgress({ study }));
    render(<StudyView />);
    expect(storedOrg()).toBe('org-2');
  });

  it('ignores an org query parameter that is not a party of the study', () => {
    search = 'id=s1&org=org-9';
    window.history.pushState({}, '', '/study?id=s1&org=org-9');
    setStudyData(
      makeProgress({
        study: makeStudy({ sponsor: { reference: 'Organization/org-1' } })
      })
    );
    render(<StudyView />);
    expect(storedOrg()).toBeNull();
  });

  it('shows participant study facts and keeps the side panel and goal', () => {
    userInfo = { fhirId: 'p1' };
    const study = setEthicsStatus(
      setStudyCollaborators(
        makeStudy({
          title: 'Sleep and mood',
          description: 'A short study about sleep.',
          sponsor: { reference: 'Organization/org-1', display: 'Alpha Lab' },
          principalInvestigator: {
            reference: 'Practitioner/p1',
            display: 'Dr Sari'
          },
          contact: [
            { telecom: [{ system: 'email', value: 'team@example.org' }] }
          ]
        }),
        [{ reference: 'Organization/org-2' }]
      ),
      { code: 'approved', reference: 'REC-42' }
    );
    setStudyData(
      makeProgress({
        study,
        batches: [CURRENT_BATCH],
        currentBatch: CURRENT_BATCH,
        totalCount: 1
      })
    );
    render(<StudyRoute />);

    const bar = screen.getByTestId('app-bar');
    expect(bar).toHaveAttribute('data-subtitle', 'By Alpha Lab');
    expect(bar).toHaveAttribute(
      'data-parents',
      JSON.stringify([{ label: 'Browse studies', href: '/studies' }])
    );
    const titles = screen.getAllByRole('heading', {
      level: 1,
      name: 'Sleep and mood'
    });
    expect(titles).toHaveLength(1);
    expect(
      screen.queryByRole('heading', { level: 2, name: 'Sleep and mood' })
    ).toBeNull();
    expect(screen.getByText('About 5 minutes')).toBeInTheDocument();
    expect(screen.getByText('PHQ-2')).toBeInTheDocument();
    const row = screen.getByTestId('schedule-row-0');
    expect(row).toHaveTextContent(formatBatchDate('2026-01-01', 'id'));
    expect(row).toHaveTextContent(formatBatchDate('2026-01-31', 'id'));
    expect(screen.getByText('Beta Lab')).toBeInTheDocument();
    expect(
      screen.getByText('Approved by an ethics committee · REC-42')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'team@example.org' })
    ).toHaveAttribute('href', 'mailto:team@example.org');
    expect(
      screen.getByText(
        'You will read what taking part means before anything is shared.'
      )
    ).toBeInTheDocument();
    expect(screen.getByTestId('collective-goal')).toBeInTheDocument();
  });

  it('falls back to the Konsulin group name when the study has no sponsor', () => {
    setStudyData(makeProgress({ study: makeStudy() }));
    render(<StudyRoute />);
    const bar = screen.getByTestId('app-bar');
    expect(bar).toHaveAttribute('data-subtitle', 'By Konsulin');
  });

  it('links the app bar back control up to the studies list despite route history', () => {
    sessionStorage.setItem('konsulin_route_history_marker', '/report');
    render(<StudyRoute />);

    const back = screen.getByRole('link', { name: 'Back to Browse studies' });
    expect(back).toHaveAttribute('href', '/studies');
    expect(
      screen.queryByRole('button', { name: 'Go back' })
    ).not.toBeInTheDocument();
  });

  it('renders the app bar directly under PageLayout outside the body wrapper', () => {
    render(<StudyRoute />);
    const bar = screen.getByTestId('app-bar');
    const layout = bar.parentElement;
    expect(layout).toHaveAttribute('data-layout', 'wide');
  });

  it('wraps the study body in the padded scroll-safe container inside ContentWraper', () => {
    render(<StudyRoute />);
    const body = screen.getByTestId('collective-goal');
    const wrapper = body.closest('.px-4');
    expect(wrapper).toHaveClass('px-4', 'pb-28', 'md:pb-8');
    expect(wrapper?.parentElement).toHaveClass('min-h-screen');
    expect(wrapper?.contains(screen.getByTestId('app-bar'))).toBe(false);
  });

  it('shows the collective goal to a guest', () => {
    userInfo = {};
    render(<StudyView />);
    expect(screen.getByTestId('collective-goal')).toBeInTheDocument();
  });

  it('shows the referral notice and still dispatches the study action', async () => {
    search = 'id=s1&ref=p_abc';
    window.history.pushState({}, '', '/study?id=s1&ref=p_abc');
    // skipcq: JS-0116 - async callback is what makes act() flush the pending effects
    await act(async () => {
      render(<StudyView />);
    });
    expect(screen.getByTestId('referral-notice')).toBeInTheDocument();
    expect(lastAction()?.label).toBe('Take part');
  });
});
