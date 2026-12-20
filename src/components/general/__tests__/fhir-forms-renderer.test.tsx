/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-argument, react/jsx-no-useless-fragment, @next/next/no-img-element, jsx-a11y/alt-text, max-lines */

import { FabProvider, useFab } from '@/context/fabContext';
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const factory = createUseTranslationsMock();
  // Cache the translator per namespace: components list it in effect deps, so
  // returning a fresh function each render would loop forever.
  const cache = new Map<string, ReturnType<typeof factory>>();
  const useTranslations = (namespace?: string) => {
    const key = namespace ?? '';
    const cached = cache.get(key);
    if (cached) return cached;
    const translator = factory(namespace);
    cache.set(key, translator);
    return translator;
  };
  return { useTranslations };
});

vi.mock('next/navigation', () => ({
  useRouter: vi
    .fn()
    .mockReturnValue({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  useSearchParams: vi.fn(() => new URLSearchParams())
}));
vi.mock('@/components/general/card-dom-mapper', () => ({
  CardDomMapper: () => null
}));
vi.mock('@/hooks/useQuestionFocus', () => ({
  useQuestionFocus: () => ({
    activeCardIndex: 0,
    setActiveCardIndex: vi.fn(),
    totalFocusable: 1,
    totalAnswerable: 1,
    cardStates: { q1: 'active' },
    displayItemLinkIds: [],
    focusableLinkIds: ['q1'],
    isRequired: vi.fn().mockReturnValue(true),
    isAnswered: vi.fn().mockReturnValue(false)
  })
}));
vi.mock('@/hooks/useCardSwipe', () => ({
  useCardSwipe: () => ({
    swipeDirection: null,
    onTouchStart: vi.fn(),
    onTouchMove: vi.fn(),
    onTouchEnd: vi.fn()
  })
}));
vi.mock('@/components/general/runtime-config-provider', () => ({
  useRuntimeConfig: () => ({
    appInfo: {},
    terminologyServer: ''
  })
}));
vi.mock('@aehrc/smart-forms-renderer', () => ({
  getResponse: vi.fn(),
  RendererThemeProvider: ({ children }: any) => <>{children}</>,
  rendererThemeOptions: {},
  rendererThemeComponentOverrides: vi.fn(() => ({})),
  useBuildForm: vi.fn().mockReturnValue(false)
}));
vi.mock('@/services/api/assessment', () => ({
  useSubmitQuestionnaire: vi.fn()
}));
vi.mock('@/hooks/useDraftAutoSave', () => ({
  useDraftAutoSave: vi.fn().mockReturnValue(vi.fn())
}));
vi.mock('@/hooks/useRequiredValidation', () => ({
  useRequiredValidation: vi.fn()
}));
vi.mock('@/lib/indexeddb', () => ({
  STORES: {
    assessmentDrafts: 'assessment_drafts',
    serviceRequests: 'service_requests'
  },
  dbGet: vi.fn().mockResolvedValue(null),
  dbSet: vi.fn().mockReturnValue(Promise.resolve()),
  dbDelete: vi.fn()
}));
vi.mock('@/services/api', () => ({ getAPI: vi.fn() }));
const { mockUseResearchProgress } = vi.hoisted(() => ({
  mockUseResearchProgress: vi.fn()
}));
vi.mock('@/services/api/research', () => ({
  useResearchProgress: mockUseResearchProgress
}));
vi.mock('@/components/general/smart-form-shell', () => ({
  SmartFormShell: ({ className, onChange }: any) => (
    <div data-testid='mock-smart-form' className={className}>
      <input data-testid='mock-form-input' onChange={onChange} />
      Smart Form
    </div>
  )
}));
vi.mock('@/components/general/page-loader', () => ({
  default: () => <div data-testid='mock-page-loader'>Loading...</div>
}));
vi.mock('@/components/icons', () => ({
  LoadingSpinnerIcon: (props: any) => (
    <svg data-testid='mock-loading-spinner' {...props} />
  )
}));
vi.mock('@/components/ui/button', () => ({
  Button: ({ children, onClick, disabled }: any) => (
    <button data-testid='mock-button' onClick={onClick} disabled={disabled}>
      {children}
    </button>
  )
}));
vi.mock('@/components/ui/drawer', () => ({
  Drawer: ({ children, open }: any) =>
    open ? <div data-testid='mock-drawer'>{children}</div> : null,
  DrawerContent: ({ children }: any) => (
    <div data-testid='mock-drawer-content'>{children}</div>
  ),
  DrawerDescription: ({ children }: any) => (
    <div data-testid='mock-drawer-description'>{children}</div>
  ),
  DrawerFooter: ({ children }: any) => (
    <div data-testid='mock-drawer-footer'>{children}</div>
  ),
  DrawerHeader: ({ children }: any) => (
    <div data-testid='mock-drawer-header'>{children}</div>
  ),
  DrawerTitle: ({ children }: any) => (
    <div data-testid='mock-drawer-title'>{children}</div>
  )
}));
vi.mock('react-toastify', () => ({ toast: { error: vi.fn() } }));
vi.mock('next/image', () => ({
  default: (props: any) => <img data-testid='mock-image' {...props} />
}));
vi.mock('@/constants/roles', () => ({
  Roles: {
    Patient: 'Patient',
    Practitioner: 'Practitioner',
    ClinicAdmin: 'ClinicAdmin'
  }
}));

import { useDraftAutoSave } from '@/hooks/useDraftAutoSave';
import { useRequiredValidation } from '@/hooks/useRequiredValidation';
import { dbGet } from '@/lib/indexeddb';
import { useSubmitQuestionnaire } from '@/services/api/assessment';
import { FhirSystems } from '@/utils/fhir/extensions';
import { getResponse, useBuildForm } from '@aehrc/smart-forms-renderer';
import type { Questionnaire, QuestionnaireResponse } from 'fhir/r4';
import type { ReadonlyURLSearchParams } from 'next/navigation';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import FhirFormsRenderer from '../fhir-forms-renderer';

const mockQuestionnaire: Questionnaire = {
  resourceType: 'Questionnaire',
  id: 'q-123',
  title: 'PHQ-9',
  status: 'active',
  item: [{ linkId: 'q1', text: 'Question 1', type: 'string' }]
};

function DirtyStateObserver({
  onDirtyState
}: {
  onDirtyState: (state: unknown) => void;
}) {
  const { state } = useFab();
  useEffect(() => {
    onDirtyState(state.action);
  }, [state.action, onDirtyState]);
  return null;
}

function setupBeforeEach() {
  vi.clearAllMocks();
  vi.mocked(mockUseResearchProgress).mockReturnValue({ data: undefined });
  vi.mocked(useRouter).mockReturnValue({
    push: vi.fn(),
    replace: vi.fn(),
    back: vi.fn()
  } as any);
  vi.mocked(useSubmitQuestionnaire).mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue({ id: 'resp-789' }),
    isLoading: false
  } as any);
  vi.mocked(useRequiredValidation).mockReturnValue({
    requiredItemEmpty: 0,
    checkRequiredIsEmpty: vi.fn(),
    invalidItems: {}
  });
  vi.mocked(useBuildForm).mockReturnValue(false);
}

describe('FhirFormsRenderer - loading state', () => {
  beforeEach(setupBeforeEach);

  it('shows PageLoader while useBuildForm returns true', () => {
    vi.mocked(useBuildForm).mockReturnValue(true);
    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );
    expect(screen.getByTestId('mock-page-loader')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-smart-form')).not.toBeInTheDocument();
  });

  it('renders SmartFormShell when useBuildForm returns false', () => {
    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );
    expect(screen.getByTestId('mock-smart-form')).toBeInTheDocument();
    expect(screen.queryByTestId('mock-page-loader')).not.toBeInTheDocument();
  });

  it('passes rendererConfigOptions with full-width stacked layout', () => {
    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );
    const cfg = vi.mocked(useBuildForm).mock.calls[0][0].rendererConfigOptions;
    expect(cfg?.itemResponsive?.labelBreakpoints).toEqual({ xs: 12, md: 12 });
    expect(cfg?.itemResponsive?.fieldBreakpoints).toEqual({ xs: 12, md: 12 });
  });

  it('hides the built-in questionnaire title because the page renders it', () => {
    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );
    const cfg = vi.mocked(useBuildForm).mock.calls[0][0].rendererConfigOptions;
    expect(cfg?.hideQuestionnaireTitle).toBe(true);
  });

  it('passes terminologyServerUrl from runtime config', () => {
    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );
    const params = vi.mocked(useBuildForm).mock.calls[0][0];
    expect(params.terminologyServerUrl).toBe('');
  });

  it('renders CardStackContainer wrapping the form', () => {
    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );
    const viewport = document.querySelector('.card-stack-viewport');
    expect(viewport).toBeInTheDocument();
    expect(
      viewport?.querySelector('[data-testid="mock-smart-form"]')
    ).not.toBeNull();
  });
});

describe('FhirFormsRenderer - research response tags', () => {
  type ActionState = { onAction?: () => void };
  let lastAction: ActionState | null | undefined;
  let mutateAsync: ReturnType<typeof vi.fn>;

  const batch = {
    id: 'batch-1',
    start: '2026-08-01',
    end: '2026-08-31',
    questionnaireIds: ['q-123', 'q-2']
  };

  /** Builds one-study progress where the current batch is `batch`. */
  const progressWith = (
    completed: string[],
    questionnaireIds: string[],
    history: {
      batchId: string;
      start: string;
      end: string;
      participated: boolean;
    }[] = []
  ) => ({
    studies: [
      {
        study: {
          resourceType: 'ResearchStudy',
          id: 'study-a',
          status: 'active',
          title: 'Study A'
        },
        batches: [{ ...batch, questionnaireIds }],
        currentBatch: { ...batch, questionnaireIds },
        completedCount: completed.length,
        totalCount: questionnaireIds.length,
        isComplete: completed.length >= questionnaireIds.length,
        firstUncompletedQuestionnaireId:
          questionnaireIds.find(id => !completed.includes(id)) ?? null,
        completedQuestionnaireIds: completed,
        history,
        consecutiveBatches: history.filter(entry => entry.participated).length
      }
    ],
    cumulativeResponses: 0,
    questionnaireResponses: [],
    completedQuestionnaireIds: completed,
    consentedStudyIds: []
  });

  const renderAndOpenDrawer = (progress: unknown) => {
    lastAction = undefined;
    vi.mocked(mockUseResearchProgress).mockReturnValue({ data: progress });
    render(
      <FabProvider>
        <FhirFormsRenderer
          questionnaire={mockQuestionnaire}
          isAuthenticated
          patientId='pat-1'
          formType='research'
        />
        <DirtyStateObserver
          onDirtyState={s => {
            lastAction = s as ActionState | null;
          }}
        />
      </FabProvider>
    );
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
    act(() => {
      lastAction?.onAction?.();
    });
  };

  const clickCta = (label: string) => {
    const button = screen
      .getAllByTestId('mock-button')
      .find(btn => btn.textContent?.toLowerCase() === label.toLowerCase());
    if (!button) throw new Error(`${label} CTA not found`);
    fireEvent.click(button);
  };

  const sentTags = () =>
    (
      mutateAsync.mock.calls[0][0] as {
        meta?: { tag?: { system?: string; code?: string }[] };
      }
    ).meta?.tag ?? [];

  beforeEach(() => {
    setupBeforeEach();
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams() as ReadonlyURLSearchParams
    );
    mutateAsync = vi.fn().mockResolvedValue({ id: 'resp-789' });
    vi.mocked(useSubmitQuestionnaire).mockReturnValue({
      mutateAsync,
      isLoading: false
    } as any);
    vi.mocked(getResponse).mockReturnValue({
      resourceType: 'QuestionnaireResponse',
      questionnaire: 'Questionnaire/q-123',
      status: 'completed',
      item: [{ linkId: 'q1', text: 'Answer 1' }]
    } as any);
  });

  it('tags a mid-batch research submission with the study and batch codings', async () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('study=study-a') as ReadonlyURLSearchParams
    );
    renderAndOpenDrawer(progressWith([], ['q-123', 'q-2']));
    clickCta('Continue');

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    const tags = sentTags();
    expect(tags).toContainEqual({
      system: FhirSystems.researchStudy,
      code: 'study-a'
    });
    expect(tags).toContainEqual({
      system: FhirSystems.researchBatch,
      code: 'batch-1'
    });
    expect(tags.some(tag => tag.system === FhirSystems.researchMilestone)).toBe(
      false
    );
  });

  it('adds the batch-complete milestone only on the first completing submission', async () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('study=study-a') as ReadonlyURLSearchParams
    );
    renderAndOpenDrawer(progressWith([], ['q-123']));
    clickCta('See Results');

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(sentTags()).toContainEqual({
      system: FhirSystems.researchMilestone,
      code: 'batch-complete'
    });
  });

  it('omits the milestone when the server already knows the batch is complete', async () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('study=study-a') as ReadonlyURLSearchParams
    );
    renderAndOpenDrawer(progressWith(['q-123'], ['q-123']));
    clickCta('See Results');

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    const tags = sentTags();
    expect(tags).toContainEqual({
      system: FhirSystems.researchBatch,
      code: 'batch-1'
    });
    expect(tags.some(tag => tag.system === FhirSystems.researchMilestone)).toBe(
      false
    );
  });

  it('tags a first-batch completion with the study-joined milestone', async () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('study=study-a') as ReadonlyURLSearchParams
    );
    renderAndOpenDrawer(
      progressWith(
        [],
        ['q-123'],
        [
          {
            batchId: 'batch-0',
            start: '2026-06-01',
            end: '2026-06-30',
            participated: false
          }
        ]
      )
    );
    clickCta('See Results');

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    const tags = sentTags();
    expect(tags).toContainEqual({
      system: FhirSystems.researchMilestone,
      code: 'batch-complete'
    });
    expect(tags).toContainEqual({
      system: FhirSystems.researchMilestone,
      code: 'study-joined'
    });
  });

  it('omits study-joined when history shows another participated batch', async () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('study=study-a') as ReadonlyURLSearchParams
    );
    renderAndOpenDrawer(
      progressWith(
        [],
        ['q-123'],
        [
          {
            batchId: 'batch-0',
            start: '2026-06-01',
            end: '2026-06-30',
            participated: true
          }
        ]
      )
    );
    clickCta('See Results');

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    const tags = sentTags();
    expect(tags).toContainEqual({
      system: FhirSystems.researchMilestone,
      code: 'batch-complete'
    });
    expect(
      tags.some(
        tag =>
          tag.system === FhirSystems.researchMilestone &&
          tag.code === 'study-joined'
      )
    ).toBe(false);
  });

  it('leaves a non-research submission without research codings', async () => {
    renderAndOpenDrawer(progressWith([], ['q-123', 'q-2']));
    clickCta('See Results');

    await waitFor(() => expect(mutateAsync).toHaveBeenCalled());
    expect(
      sentTags().some(
        tag =>
          tag.system === FhirSystems.researchStudy ||
          tag.system === FhirSystems.researchBatch ||
          tag.system === FhirSystems.researchMilestone
      )
    ).toBe(false);
  });
});

describe('FhirFormsRenderer - research drafts', () => {
  const batch = {
    id: 'batch-1',
    start: '2026-08-01',
    end: '2026-08-31',
    questionnaireIds: ['q-123', 'q-2']
  };

  const progress = {
    studies: [
      {
        study: {
          resourceType: 'ResearchStudy',
          id: 'study-a',
          status: 'active',
          title: 'Study A'
        },
        batches: [batch],
        currentBatch: batch,
        completedCount: 0,
        totalCount: 2,
        isComplete: false,
        firstUncompletedQuestionnaireId: 'q-123',
        completedQuestionnaireIds: [],
        history: [],
        consecutiveBatches: 0
      }
    ],
    cumulativeResponses: 0,
    questionnaireResponses: [],
    completedQuestionnaireIds: [],
    consentedStudyIds: []
  };

  const draftResponse: QuestionnaireResponse = {
    resourceType: 'QuestionnaireResponse',
    questionnaire: 'Questionnaire/q-123',
    status: 'in-progress',
    item: [{ linkId: 'q1', text: 'Draft answer' }]
  };

  beforeEach(() => {
    setupBeforeEach();
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams() as ReadonlyURLSearchParams
    );
    vi.mocked(dbGet).mockResolvedValue(null);
  });

  /** Captures the autosave buildData callback from the latest render. */
  const captureBuildData = () => {
    let builder:
      | ((response: QuestionnaireResponse) => Record<string, unknown>)
      | undefined;
    vi.mocked(useDraftAutoSave).mockImplementation((_store, buildData) => {
      builder = buildData;
      return vi.fn();
    });
    return () => {
      if (!builder) throw new Error('autosave buildData was not captured');
      return builder(draftResponse);
    };
  };

  it('autosave in a research flow stores studyId and the current batch end with the draft', () => {
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('study=study-a') as ReadonlyURLSearchParams
    );
    vi.mocked(mockUseResearchProgress).mockReturnValue({ data: progress });
    const getDraft = captureBuildData();

    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
        formType='research'
      />
    );

    expect(getDraft()).toMatchObject({
      studyId: 'study-a',
      batchEnd: '2026-08-31'
    });
  });

  it('autosave outside a research flow omits studyId and batchEnd', () => {
    vi.mocked(mockUseResearchProgress).mockReturnValue({ data: progress });
    const getDraft = captureBuildData();

    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );

    const draft = getDraft();
    expect(draft).not.toHaveProperty('studyId');
    expect(draft).not.toHaveProperty('batchEnd');
  });

  it('restores an unsubmitted draft', async () => {
    vi.mocked(dbGet).mockResolvedValue({
      response: draftResponse
    } as unknown as { response: QuestionnaireResponse });

    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );

    await waitFor(() => {
      const calls = vi.mocked(useBuildForm).mock.calls;
      expect(calls.at(-1)?.[0].questionnaireResponse).toEqual(draftResponse);
    });
  });

  it('ignores a saved submitted copy (response.id set)', async () => {
    const submitted = { ...draftResponse, id: 'resp-789' };
    vi.mocked(dbGet).mockResolvedValue({
      response: submitted
    } as unknown as { response: QuestionnaireResponse });

    render(
      <FhirFormsRenderer
        questionnaire={mockQuestionnaire}
        isAuthenticated
        patientId='pat-1'
      />
    );

    await act(async () => {
      await Promise.resolve();
    });

    expect(dbGet).toHaveBeenCalled();
    const calls = vi.mocked(useBuildForm).mock.calls;
    expect(
      calls.some(call => call[0].questionnaireResponse?.id === 'resp-789')
    ).toBe(false);
  });
});

describe('FhirFormsRenderer - Kirim removal and FAB dirty state', () => {
  type DirtyState = {
    label?: string;
    disabled?: boolean;
    onAction?: () => void;
    icon?: unknown;
  };
  let lastDirtyState: DirtyState | null | undefined;

  beforeEach(() => {
    setupBeforeEach();
    lastDirtyState = undefined;
  });

  const renderWithObserver = (extraProps?: Record<string, unknown>) =>
    render(
      <FabProvider>
        <FhirFormsRenderer
          questionnaire={mockQuestionnaire}
          isAuthenticated
          patientId='pat-1'
          {...extraProps}
        />
        <DirtyStateObserver
          onDirtyState={s => {
            lastDirtyState = s;
          }}
        />
      </FabProvider>
    );

  it('renders the drawer title with text-card-title instead of text-2xl and font-bold', () => {
    renderWithObserver();
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
    act(() => {
      lastDirtyState?.onAction?.();
    });
    const title = screen.getByTestId('mock-drawer-title').firstElementChild;
    expect(title).toHaveClass('mb-2', 'text-card-title');
    expect(title).not.toHaveClass('text-2xl');
    expect(title).not.toHaveClass('font-bold');
  });

  it('does not render a Kirim button', () => {
    renderWithObserver();
    expect(screen.queryByText('Kirim')).not.toBeInTheDocument();
  });

  it('does not set FAB action state on initial mount', () => {
    renderWithObserver();
    expect(lastDirtyState).toBeNull();
  });

  it('sets FAB action state after first form change interaction', () => {
    renderWithObserver();
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
    expect(lastDirtyState).not.toBeNull();
    expect(lastDirtyState?.label).toBe('Submit');
    expect(lastDirtyState?.disabled).toBe(false);
    expect(typeof lastDirtyState?.onAction).toBe('function');
  });

  it('sets disabled=true when required items are empty', () => {
    vi.mocked(useRequiredValidation).mockReturnValue({
      requiredItemEmpty: 2,
      checkRequiredIsEmpty: vi.fn(),
      invalidItems: { q1: { issue: [{ code: 'required' }] } }
    } as any);
    renderWithObserver();
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
    expect(lastDirtyState?.disabled).toBe(true);
  });

  it('sets disabled=true for practitioner without patientId', () => {
    render(
      <FabProvider>
        <FhirFormsRenderer
          questionnaire={mockQuestionnaire}
          isAuthenticated
          patientId=''
          role='Practitioner'
        />
        <DirtyStateObserver
          onDirtyState={s => {
            lastDirtyState = s;
          }}
        />
      </FabProvider>
    );
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
    expect(lastDirtyState?.disabled).toBe(true);
  });

  it('provides icon component in action state after form interaction', () => {
    renderWithObserver();
    expect(lastDirtyState).toBeNull();
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
    expect(typeof lastDirtyState?.icon).toMatch(/function|object/);
  });

  it('calls onAction from action state opens the drawer', () => {
    renderWithObserver();
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
    act(() => {
      lastDirtyState?.onAction?.();
    });
    expect(screen.getByTestId('mock-drawer')).toBeInTheDocument();
  });

  it('shares the study-scoped invite from the completion drawer', async () => {
    const share = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'share', {
      value: share,
      configurable: true
    });
    vi.mocked(useSearchParams).mockReturnValue(
      new URLSearchParams('study=study-x') as ReadonlyURLSearchParams
    );
    const batch = {
      id: 'batch-1',
      start: '2026-08-01',
      end: '2026-08-31',
      questionnaireIds: ['q-123']
    };
    vi.mocked(mockUseResearchProgress).mockReturnValue({
      data: {
        studies: [
          {
            study: {
              resourceType: 'ResearchStudy',
              id: 'study-x',
              status: 'active',
              title: 'Study X'
            },
            batches: [batch],
            currentBatch: batch,
            completedCount: 1,
            totalCount: 1,
            isComplete: true,
            firstUncompletedQuestionnaireId: null,
            completedQuestionnaireIds: ['q-123'],
            history: [],
            consecutiveBatches: 0
          }
        ],
        cumulativeResponses: 0,
        questionnaireResponses: [],
        completedQuestionnaireIds: ['q-123'],
        consentedStudyIds: []
      }
    });
    renderWithObserver({ formType: 'research' });
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
    act(() => {
      lastDirtyState?.onAction?.();
    });

    fireEvent.click(screen.getByTestId('share-research-footer'));

    await waitFor(() => {
      expect(share).toHaveBeenCalledWith({
        title: 'Study X',
        text: `I'm taking part in Study X on Konsulin. Join me:\n${window.location.origin}/study?id=study-x&ref=p_pat-1`,
        url: `${window.location.origin}/study?id=study-x&ref=p_pat-1`
      });
    });
  });
});

describe('FhirFormsRenderer - auto-open submit drawer', () => {
  beforeEach(() => {
    setupBeforeEach();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const renderPractitioner = (patientId = 'pat-1') =>
    render(
      <FabProvider>
        <FhirFormsRenderer
          questionnaire={mockQuestionnaire}
          isAuthenticated
          patientId={patientId}
          role='Practitioner'
          practitionerId='prac-1'
        />
      </FabProvider>
    );

  const changeForm = () => {
    fireEvent.change(screen.getByTestId('mock-form-input'), {
      target: { value: 'a' }
    });
  };

  it('opens the submit drawer after the settle delay once required items are answered', () => {
    renderPractitioner();
    changeForm();
    expect(screen.queryByTestId('mock-drawer')).not.toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByTestId('mock-drawer')).toBeInTheDocument();
  });

  it('does not auto-open while required items are empty', () => {
    vi.mocked(useRequiredValidation).mockReturnValue({
      requiredItemEmpty: 2,
      checkRequiredIsEmpty: vi.fn(),
      invalidItems: { q1: { issue: [{ code: 'required' }] } }
    } as any);
    renderPractitioner();
    changeForm();
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(screen.queryByTestId('mock-drawer')).not.toBeInTheDocument();
  });

  it('does not auto-open for a practitioner without patientId', () => {
    renderPractitioner('');
    changeForm();
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(screen.queryByTestId('mock-drawer')).not.toBeInTheDocument();
  });

  it('does not auto-open before any form interaction', () => {
    renderPractitioner();
    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(screen.queryByTestId('mock-drawer')).not.toBeInTheDocument();
  });
});
