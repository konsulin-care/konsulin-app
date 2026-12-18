import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { setResearchTarget } from '@/utils/fhir/research-target';
import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ResearcherStudyCard from '../researcher-study-card';

const { mockUseStudyCardCounts } = vi.hoisted(() => ({
  mockUseStudyCardCounts: vi.fn()
}));

type EntriesCallback = (entries: IntersectionObserverEntry[]) => void;

let observedCallback: EntriesCallback | undefined;

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api/research-counts', () => ({
  useStudyCardCounts: (
    studyId?: string,
    batchId?: string,
    options?: { includeCompletions?: boolean; enabled?: boolean }
  ) => mockUseStudyCardCounts(studyId, batchId, options)
}));

/**
 * Installs a controllable IntersectionObserver stub.
 *
 * @param visibleOnObserve - Whether observing reports an intersecting entry.
 */
function stubIntersectionObserver(visibleOnObserve: boolean): void {
  observedCallback = undefined;
  class MockIntersectionObserver {
    observe = vi.fn((target: Element) => {
      if (visibleOnObserve) {
        observedCallback?.([
          { isIntersecting: true, target } as IntersectionObserverEntry
        ]);
      }
    });
    unobserve = vi.fn();
    disconnect = vi.fn();
    constructor(callback: EntriesCallback) {
      observedCallback = callback;
    }
  }

  vi.stubGlobal(
    'IntersectionObserver',
    MockIntersectionObserver as unknown as typeof IntersectionObserver
  );
}

/** Reports the card as visible to the registered intersection observer. */
function reportVisible(): void {
  act(() => {
    observedCallback?.([{ isIntersecting: true } as IntersectionObserverEntry]);
  });
}

/**
 * Builds a study with two batches and a participant target.
 *
 * @param batches - Batches to attach, defaults to two fixed batches.
 * @returns The researcher study fixture.
 */
function makeStudy(
  batches: ResearchStudyWithBatches['batches'] = [
    {
      id: 'batch-1',
      start: '2026-01-01',
      end: '2026-01-31',
      questionnaireIds: ['phq2']
    },
    {
      id: 'batch-2',
      start: '2026-02-01',
      end: '2026-02-28',
      questionnaireIds: ['phq2']
    }
  ]
): ResearchStudyWithBatches {
  return {
    study: setResearchTarget(
      {
        resourceType: 'ResearchStudy',
        id: 'study-1',
        status: 'active',
        title: 'Sleep and Mood',
        sponsor: { reference: 'Organization/sleep-lab', display: 'Sleep Lab' }
      },
      100
    ),
    batches,
    currentBatch: batches.at(-1) ?? null,
    daysRemaining: 12
  };
}

/**
 * Builds a study with three batches that started before the reference date.
 *
 * @returns The researcher study fixture with three started batches.
 */
function makeThreeBatchStudy(): ResearchStudyWithBatches {
  return makeStudy([
    {
      id: 'batch-1',
      start: '2026-01-01',
      end: '2026-01-31',
      questionnaireIds: ['phq2']
    },
    {
      id: 'batch-2',
      start: '2026-02-01',
      end: '2026-02-28',
      questionnaireIds: ['phq2']
    },
    {
      id: 'batch-3',
      start: '2026-03-01',
      end: '2026-03-31',
      questionnaireIds: ['phq2']
    }
  ]);
}

describe('ResearcherStudyCard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubIntersectionObserver(true);
    mockUseStudyCardCounts.mockImplementation((_studyId, batchId) =>
      batchId
        ? {
            responses: 9,
            completions: 7,
            participants: 42,
            isPending: false
          }
        : {
            responses: 0,
            completions: 0,
            participants: 42,
            isPending: false
          }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders pulsing skeletons instead of zeros while the card batch is pending', () => {
    mockUseStudyCardCounts.mockReturnValue({
      responses: 0,
      completions: 0,
      participants: 0,
      isPending: true
    });

    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    const responsesRow = screen.getByTestId('responses-row');
    expect(within(responsesRow).getByTestId('responses-skeleton')).toHaveClass(
      'animate-pulse'
    );
    expect(responsesRow).not.toHaveTextContent('0 responses');

    const completionsRow = screen.getByTestId('completions-row');
    expect(
      within(completionsRow).getByTestId('completions-skeleton')
    ).toHaveClass('animate-pulse');
    expect(completionsRow).not.toHaveTextContent('0 finished');

    const participantRow = screen.getByTestId('participant-row');
    expect(
      within(participantRow).getByTestId('participant-progress-skeleton')
    ).toHaveClass('animate-pulse');
    expect(participantRow).not.toHaveTextContent('0 of 100 participants');
  });

  it('links the title to the manage page and renders no Manage study button', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    const title = screen.getByRole('heading', { name: 'Sleep and Mood' });
    expect(title).toBeInTheDocument();
    expect(title).toHaveClass('text-card-title');
    expect(title).not.toHaveClass('text-base', 'font-semibold', 'font-bold');
    const link = screen.getByRole('link', { name: /Sleep and Mood/ });
    expect(link).toHaveAttribute('href', '/research/manage?id=study-1');
    expect(link).toHaveClass('after:absolute', 'after:inset-0');
    expect(link.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');

    expect(
      screen.queryByRole('button', { name: 'Manage study' })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: 'Manage study' })
    ).not.toBeInTheDocument();
  });

  it('renders every row and a footer share button', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(screen.getByText('Sleep Lab')).toBeInTheDocument();
    expect(screen.getByTestId('study-status-chip')).toBeInTheDocument();
    expect(screen.getByTestId('batch-segments')).toBeInTheDocument();
    expect(
      screen.getByText('Batch 2 of 2 · closes 28 Feb 2026')
    ).toBeInTheDocument();
    expect(screen.getByTestId('participant-progress')).toBeInTheDocument();
    expect(screen.getByTestId('responses-row')).toBeInTheDocument();
    expect(screen.getByTestId('completions-row')).toBeInTheDocument();
    expect(screen.getByTestId('findings-row')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Click to share' })
    ).toBeInTheDocument();
  });

  it('shows No batches yet when the study has no batches', () => {
    render(<ResearcherStudyCard study={makeStudy([])} today='2026-02-10' />);

    expect(screen.getAllByText('No batches yet').length).toBeGreaterThan(0);
    expect(screen.getByTestId('findings-row')).toHaveTextContent(
      'Findings 0 of 0'
    );
    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', undefined, {
      includeCompletions: false,
      enabled: true
    });
  });

  it('passes the study-wide joined count to progress and shows responses', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(screen.getByText('42 of 100 participants')).toBeInTheDocument();
    expect(screen.getByText('9 responses')).toBeInTheDocument();
    expect(screen.queryByTestId('participant-progress-scope')).toBeNull();
    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', 'batch-2', {
      includeCompletions: true,
      enabled: true
    });
  });

  it('issues one batch request per card carrying all three count entries', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    const enabledCalls = mockUseStudyCardCounts.mock.calls.filter(
      ([, , options]) => options?.enabled === true
    );
    expect(enabledCalls).toHaveLength(1);
    expect(enabledCalls[0]).toEqual([
      'study-1',
      'batch-2',
      { includeCompletions: true, enabled: true }
    ]);
  });

  it('renders the common error title instead of count rows when the batch query failed', () => {
    mockUseStudyCardCounts.mockReturnValue({
      responses: 0,
      completions: 0,
      participants: 0,
      isPending: false,
      isError: true
    });

    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    const alert = screen.getByTestId('card-counts-error');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent('Something went wrong');
    expect(screen.queryByTestId('participant-row')).not.toBeInTheDocument();
    expect(screen.queryByTestId('responses-row')).not.toBeInTheDocument();
    expect(screen.queryByTestId('completions-row')).not.toBeInTheDocument();
    expect(screen.getByTestId('findings-row')).toBeInTheDocument();
  });

  it('renders the response, completion and participant counts from that batch', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(screen.getByText('42 of 100 participants')).toBeInTheDocument();
    expect(screen.getByText('9 responses')).toBeInTheDocument();
    expect(screen.getByText('7 finished')).toBeInTheDocument();
  });

  it('omits the completion entry when the focus batch has not started', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2025-12-01' />);

    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', undefined, {
      includeCompletions: false,
      enabled: true
    });
    expect(screen.queryByTestId('completions-row')).not.toBeInTheDocument();
  });

  it('passes the study-wide joined count to progress and shows responses', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(screen.getByText('42 of 100 participants')).toBeInTheDocument();
    expect(screen.getByText('9 responses')).toBeInTheDocument();
    expect(screen.queryByTestId('participant-progress-scope')).toBeNull();
    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', 'batch-2', {
      includeCompletions: true,
      enabled: true
    });
  });

  it('falls back to the latest started batch for responses when no batch is open', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2027-02-10' />);

    expect(screen.getByText('42 of 100 participants')).toBeInTheDocument();
    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', 'batch-2', {
      includeCompletions: true,
      enabled: true
    });
  });

  it('renders no finished-trend row for a study with several started batches', () => {
    render(
      <ResearcherStudyCard study={makeThreeBatchStudy()} today='2026-03-10' />
    );

    expect(screen.queryByTestId('finished-trend-row')).not.toBeInTheDocument();
    expect(screen.queryByText('12 → 9 → 7 finished')).not.toBeInTheDocument();
  });

  it('renders the focus batch completions from the batch-counts query', () => {
    render(
      <ResearcherStudyCard study={makeThreeBatchStudy()} today='2026-03-10' />
    );

    expect(screen.getByTestId('completions-row')).toHaveTextContent(
      '7 finished'
    );
    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', 'batch-3', {
      includeCompletions: true,
      enabled: true
    });
  });

  it('renders the responses line with zero and no completions line when no batch started', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2025-12-01' />);

    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', undefined, {
      includeCompletions: false,
      enabled: true
    });
    expect(screen.getByTestId('responses-row')).toHaveTextContent(
      '0 responses'
    );
    expect(screen.queryByTestId('completions-row')).not.toBeInTheDocument();
  });

  it('renders the share footer as the last direct child of the section', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    const section = screen.getByTestId('researcher-study-card');
    const share = screen.getByRole('button', { name: 'Click to share' });

    expect(section.lastElementChild).toBe(share);
  });

  it('keeps the count bundle unrequested until the card reports itself visible', () => {
    stubIntersectionObserver(false);
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', 'batch-2', {
      includeCompletions: true,
      enabled: false
    });

    reportVisible();

    expect(mockUseStudyCardCounts).toHaveBeenLastCalledWith(
      'study-1',
      'batch-2',
      { includeCompletions: true, enabled: true }
    );
  });

  it('renders counts restored from the persisted cache while never visible', () => {
    stubIntersectionObserver(false);
    mockUseStudyCardCounts.mockReturnValue({
      responses: 9,
      completions: 7,
      participants: 42,
      isPending: false
    });

    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(mockUseStudyCardCounts).toHaveBeenCalledWith('study-1', 'batch-2', {
      includeCompletions: true,
      enabled: false
    });
    expect(screen.getByText('42 of 100 participants')).toBeInTheDocument();
    expect(screen.getByText('9 responses')).toBeInTheDocument();
    expect(screen.getByText('7 finished')).toBeInTheDocument();
    expect(screen.queryByTestId('responses-skeleton')).not.toBeInTheDocument();
  });
});
