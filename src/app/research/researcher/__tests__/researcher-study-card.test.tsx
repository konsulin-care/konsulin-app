import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { setResearchTarget } from '@/utils/fhir/research-target';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ResearcherStudyCard from '../researcher-study-card';

const { mockUseStudyParticipantCount, mockUseBatchParticipantCount } =
  vi.hoisted(() => ({
    mockUseStudyParticipantCount: vi.fn(),
    mockUseBatchParticipantCount: vi.fn()
  }));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api/research-counts', () => ({
  useStudyParticipantCount: (studyId?: string) =>
    mockUseStudyParticipantCount(studyId),
  useBatchParticipantCount: (batch: unknown) =>
    mockUseBatchParticipantCount(batch)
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

describe('ResearcherStudyCard', () => {
  beforeEach(() => {
    mockUseStudyParticipantCount.mockReturnValue({
      data: 12,
      isLoading: false
    });
    mockUseBatchParticipantCount.mockReturnValue({
      data: 7,
      isLoading: false
    });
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
  });

  it('shows the open batch response count with its scope label', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2026-02-10' />);

    expect(screen.getByText('7 of 100 participants')).toBeInTheDocument();
    expect(screen.getByTestId('participant-progress-scope')).toHaveTextContent(
      'In batch 2'
    );
    expect(mockUseBatchParticipantCount).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'batch-2' })
    );
  });

  it('shows the study-wide count when no batch is open', () => {
    render(<ResearcherStudyCard study={makeStudy()} today='2027-02-10' />);

    expect(screen.getByText('12 of 100 participants')).toBeInTheDocument();
    expect(
      screen.queryByTestId('participant-progress-scope')
    ).not.toBeInTheDocument();
    expect(mockUseBatchParticipantCount).toHaveBeenCalledWith(null);
  });
});
