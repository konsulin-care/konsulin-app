import type { ActionConfig } from '@/components/fab/types';
import type { FabAction } from '@/context/fabContext';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import StudyView from '../study-view';

const push = vi.fn();
const dispatch = vi.fn();
let search = 'id=s1';
let studyResult: { data: unknown; isLoading: boolean; isError: boolean };
let progressResult: { data: unknown };

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(search)
}));
vi.mock('@/context/auth/authContext', () => ({
  useAuth: () => ({ state: { userInfo: {} }, dispatch: vi.fn() })
}));
vi.mock('@/context/fabContext', () => ({
  useFab: () => ({ state: {}, dispatch })
}));
vi.mock('@/components/general/runtime-config-provider', () => ({
  useRuntimeConfig: () => ({ konsulinOrganizationId: '' })
}));
vi.mock('@/hooks/useReferralWrite', () => ({ useReferralWrite: vi.fn() }));
vi.mock('@/services/api/research', () => ({
  useResearchProgress: () => progressResult,
  useConsentToStudy: () => ({ mutate: vi.fn() })
}));
vi.mock('@/services/api/research-study', () => ({
  useStudyById: () => studyResult
}));
vi.mock('../study-side-facts', () => ({ StudySideFacts: () => null }));
vi.mock('../../research/consent-drawer', () => ({
  default: ({ open, onAgree }: { open: boolean; onAgree: () => void }) =>
    open ? (
      <button type='button' onClick={onAgree}>
        agree-drawer
      </button>
    ) : null
}));

/** Builds a minimal study progress fixture. */
function makeProgress() {
  return {
    study: { resourceType: 'ResearchStudy', id: 's1', status: 'active' },
    batches: [],
    currentBatch: null,
    completedCount: 0,
    totalCount: 1,
    isComplete: false,
    firstUncompletedQuestionnaireId: 'q1',
    completedQuestionnaireIds: [],
    history: []
  };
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
    window.history.pushState({}, '', '/study?id=s1');
    studyResult = { data: makeProgress(), isLoading: false, isError: false };
    progressResult = { data: undefined };
  });

  it('renders the not-found state for an unknown id', () => {
    studyResult = { data: null, isLoading: false, isError: false };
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
    window.localStorage.setItem('konsulin_consent_s1', '1');
    render(<StudyView />);
    const action = lastAction();
    expect(action?.label).toBe('Start');
    expect(action?.secondary?.[0].label).toBe('Share this study');
  });

  it('dispatches Share as the only primary for a closed study', () => {
    studyResult = {
      data: {
        ...makeProgress(),
        study: { resourceType: 'ResearchStudy', id: 's1', status: 'closed' }
      },
      isLoading: false,
      isError: false
    };
    render(<StudyView />);
    const action = lastAction();
    expect(action?.label).toBe('Share this study');
    expect(action?.secondary).toBeUndefined();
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
