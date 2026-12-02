import { render } from '@testing-library/react';
import { CalendarPlus, ClipboardList, Share2 } from 'lucide-react';
import type { Dispatch } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

import type { ActionConfig } from '@/components/fab/types';
import type { FabAction } from '@/context/fabContext';
import enCommon from '@/messages/en/common.json';
import type { ResearchBatch, StudyProgress } from '@/utils/fhir/research';

const { mockFabDispatch, mockPush, mockAddToCalendar, mockHandleShare } =
  vi.hoisted(() => ({
    mockFabDispatch: vi.fn<Dispatch<FabAction>>(),
    mockPush: vi.fn(),
    mockAddToCalendar: vi.fn(),
    mockHandleShare: vi.fn<() => Promise<void>>()
  }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush })
}));

vi.mock('@/context/fabContext', () => ({
  useFab: () => ({ state: {}, dispatch: mockFabDispatch })
}));

vi.mock('@/utils/calendar/open', () => ({
  addToCalendar: mockAddToCalendar
}));

vi.mock('@/hooks/useShareStudy', () => ({
  useShareStudy: () => ({
    shareUrl: '',
    copied: false,
    handleShare: mockHandleShare
  })
}));

import type { ReportFabProps } from '../report-fab';
import { ReportFab } from '../report-fab';

const STUDY_TITLE = 'Mental Health Survey';
const TODAY = '2026-08-15';

const AUGUST_BATCH: ResearchBatch = {
  id: 'b1',
  start: '2026-08-01',
  end: '2026-08-31',
  questionnaireIds: ['phq2', 'ocean']
};
const SEPTEMBER_BATCH: ResearchBatch = {
  id: 'b2',
  start: '2026-09-01',
  end: '2026-09-30',
  questionnaireIds: ['phq2']
};

/** StudyProgress fixture with a two-questionnaire open batch by default. */
function makeStudy(overrides: Partial<StudyProgress> = {}): StudyProgress {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id: 'research',
      status: 'active',
      title: STUDY_TITLE,
      description: 'A longitudinal survey.'
    },
    batches: [AUGUST_BATCH],
    currentBatch: null,
    completedCount: 0,
    totalCount: 0,
    isComplete: false,
    firstUncompletedQuestionnaireId: null,
    completedQuestionnaireIds: [],
    history: [],
    ...overrides
  };
}

/** Renders the FAB for a patient visitor with default study context. */
function renderFab(
  study: StudyProgress | null,
  overrides: Partial<ReportFabProps> = {}
) {
  return render(
    <ReportFab
      study={study}
      studyId='research'
      today={TODAY}
      isGuest={false}
      hasResponses={false}
      isPatient
      fhirId='pat-1'
      {...overrides}
    />
  );
}

/** Returns the last non-null SET_ACTION config dispatched to the FAB. */
function dispatchedAction(): ActionConfig {
  const configs = mockFabDispatch.mock.calls
    .map(([action]) => action)
    .filter(
      (action): action is Extract<FabAction, { type: 'SET_ACTION' }> =>
        action.type === 'SET_ACTION'
    )
    .map(action => action.config)
    .filter((config): config is ActionConfig => config !== null);
  const config = configs.at(-1);
  if (config === undefined) {
    throw new Error('ReportFab dispatched no non-null SET_ACTION config');
  }
  return config;
}

/** Returns the last SET_ACTION config dispatched, including a null clear. */
function lastDispatchedConfig(): ActionConfig | null {
  const configs = mockFabDispatch.mock.calls
    .map(([action]) => action)
    .filter(
      (action): action is Extract<FabAction, { type: 'SET_ACTION' }> =>
        action.type === 'SET_ACTION'
    )
    .map(action => action.config);
  return configs.at(-1) ?? null;
}

describe('ReportFab guest claim deadline', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('still offers the claim action when the deadline is in the future', () => {
    renderFab(makeStudy(), {
      isGuest: true,
      hasResponses: true,
      isPatient: false,
      fhirId: undefined,
      claimDeadline: Date.now() + 60_000
    });
    const action = dispatchedAction();
    expect(action.label).toBe(enCommon.report.fab_claim);
    expect(action.variant).toBe('primary');
  });

  it('offers no claim action once the deadline has passed', () => {
    renderFab(makeStudy(), {
      isGuest: true,
      hasResponses: true,
      isPatient: false,
      fhirId: undefined,
      claimDeadline: Date.now() - 60_000
    });
    expect(lastDispatchedConfig()).toBeNull();
  });
});

describe('ReportFab patient actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("offers 'Lanjutkan' with ClipboardList while the current batch is open and incomplete", async () => {
    // A future batch also exists: the open incomplete batch has priority.
    const { container } = renderFab(
      makeStudy({
        batches: [AUGUST_BATCH, SEPTEMBER_BATCH],
        currentBatch: AUGUST_BATCH,
        totalCount: 2,
        completedCount: 1,
        firstUncompletedQuestionnaireId: 'phq2'
      })
    );
    // The FAB renders nothing visible itself; it only dispatches.
    expect(container).toBeEmptyDOMElement();
    const action = dispatchedAction();
    expect(action.label).toBe(enCommon.report.fab_continue);
    expect(action.icon).toBe(ClipboardList);
    await action.onAction();
    expect(mockPush).toHaveBeenCalledWith(
      '/assessments?id=phq2&study=research'
    );
  });

  it('offers the localized remind label with CalendarPlus when a next batch exists', async () => {
    renderFab(
      makeStudy({
        batches: [AUGUST_BATCH, SEPTEMBER_BATCH],
        currentBatch: AUGUST_BATCH
      })
    );
    const action = dispatchedAction();
    expect(action.label).toBe(enCommon.report.fab_remind);
    expect(action.icon).toBe(CalendarPlus);
    await action.onAction();
    expect(mockAddToCalendar).toHaveBeenCalledWith(
      expect.objectContaining({
        startDate: '2026-09-01',
        title: expect.stringContaining(STUDY_TITLE)
      })
    );
  });

  it('passes a date-only startDate when the next batch start is a timestamp', async () => {
    renderFab(
      makeStudy({
        batches: [
          AUGUST_BATCH,
          { ...SEPTEMBER_BATCH, start: '2026-09-01T00:00:00+07:00' }
        ],
        currentBatch: AUGUST_BATCH
      })
    );
    const action = dispatchedAction();
    expect(action.label).toBe(enCommon.report.fab_remind);
    await action.onAction();
    expect(mockAddToCalendar).toHaveBeenCalledWith(
      expect.objectContaining({ startDate: '2026-09-01' })
    );
  });

  it('carries a secondary share action on the continue primary', async () => {
    renderFab(
      makeStudy({
        batches: [AUGUST_BATCH, SEPTEMBER_BATCH],
        currentBatch: AUGUST_BATCH,
        firstUncompletedQuestionnaireId: 'phq2'
      })
    );
    const action = dispatchedAction();
    const secondary = action.secondary ?? [];
    expect(secondary).toHaveLength(1);
    expect(secondary[0].label).toBe(enCommon.report.fab_share);
    expect(secondary[0].icon).toBe(Share2);
    await secondary[0].onAction();
    expect(mockHandleShare).toHaveBeenCalledTimes(1);
  });

  it('carries a secondary share action on the remind primary', async () => {
    renderFab(
      makeStudy({
        batches: [AUGUST_BATCH, SEPTEMBER_BATCH],
        currentBatch: AUGUST_BATCH
      })
    );
    const action = dispatchedAction();
    const secondary = action.secondary ?? [];
    expect(secondary).toHaveLength(1);
    expect(secondary[0].label).toBe(enCommon.report.fab_share);
    expect(secondary[0].icon).toBe(Share2);
    await secondary[0].onAction();
    expect(mockHandleShare).toHaveBeenCalledTimes(1);
  });

  it('offers the localized share label with Share2 when no next batch exists', async () => {
    renderFab(
      makeStudy({ batches: [AUGUST_BATCH], currentBatch: AUGUST_BATCH })
    );
    const action = dispatchedAction();
    expect(action.label).toBe(enCommon.report.fab_share);
    expect(action.icon).toBe(Share2);
    expect(action.secondary ?? []).toHaveLength(0);
    await action.onAction();
    expect(mockHandleShare).toHaveBeenCalledTimes(1);
  });
});
