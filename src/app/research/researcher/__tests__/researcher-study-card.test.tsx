import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { setResearchTarget } from '@/utils/fhir/research-target';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResearcherStudyCard from '../researcher-study-card';

const {
  mockUseBatchCounts,
  mockUseBatchCompletions,
  mockUseStudyParticipantCount
} = vi.hoisted(() => ({
  mockUseBatchCounts: vi.fn(),
  mockUseBatchCompletions: vi.fn(),
  mockUseStudyParticipantCount: vi.fn()
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api/research-counts', () => ({
  useBatchCounts: (batchId?: string) => mockUseBatchCounts(batchId),
  useBatchCompletions: (batchIds: string[]) =>
    mockUseBatchCompletions(batchIds),
  useStudyParticipantCount: (studyId?: string) =>
    mockUseStudyParticipantCount(studyId)
}));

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
    mockUseBatchCounts.mockReturnValue({ responses: 9, completions: 7 });
    mockUseBatchCompletions.mockReturnValue([12, 9, 7]);
    mockUseStudyParticipantCount.mockReturnValue({ data: 42 });
  });

  it('links the title to the manage page and renders no Manage study button', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(
      screen.getByRole('heading', { name: 'Sleep and Mood' })
    ).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Sleep and Mood/ });
    expect(link).toHaveAttribute('href', '/research/manage?id=study-1');
    expect(link).toHaveClass('after:absolute', 'after:inset-0');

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
    expect(mockUseBatchCounts).toHaveBeenCalledWith(undefined);
  });

  it('passes the study-wide joined count to progress and shows responses', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(screen.getByText('42 of 100 participants')).toBeInTheDocument();
    expect(screen.getByText('9 responses')).toBeInTheDocument();
    expect(screen.queryByTestId('participant-progress-scope')).toBeNull();
    expect(mockUseStudyParticipantCount).toHaveBeenCalledWith('study-1');
    expect(mockUseBatchCounts).toHaveBeenCalledWith('batch-2');
  });

  it('falls back to the latest started batch for responses when no batch is open', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2027-02-10' />);

    expect(screen.getByText('42 of 100 participants')).toBeInTheDocument();
    expect(mockUseBatchCounts).toHaveBeenCalledWith('batch-2');
    expect(mockUseBatchCompletions).toHaveBeenCalledWith([
      'batch-1',
      'batch-2'
    ]);
  });

  it('shows the completions trend when more than one batch started', () => {
    render(
      <ResearcherStudyCard study={makeThreeBatchStudy()} today='2026-03-10' />
    );

    expect(screen.getByText('12 → 9 → 7 finished')).toBeInTheDocument();
    expect(mockUseBatchCompletions).toHaveBeenCalledWith([
      'batch-1',
      'batch-2',
      'batch-3'
    ]);
  });

  it('omits the completions trend when only one batch started', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-01-10' />);

    expect(screen.queryByTestId('finished-trend-row')).not.toBeInTheDocument();
    expect(mockUseBatchCompletions).toHaveBeenCalledWith(['batch-1']);
  });

  it('renders the share footer as the last direct child of the section', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    const section = screen.getByTestId('researcher-study-card');
    const share = screen.getByRole('button', { name: 'Click to share' });

    expect(section.lastElementChild).toBe(share);
  });
});
