import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AtAGlance from '../at-a-glance';
import GetStartedCard from '../get-started-card';

const { mockUseResearcherDashboard } = vi.hoisted(() => ({
  mockUseResearcherDashboard: vi.fn()
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api/researcher', () => ({
  useResearcherDashboard: (practitionerId?: string) =>
    mockUseResearcherDashboard(practitionerId)
}));

interface BatchInput {
  id: string;
  start: string;
  end: string;
}

/**
 * Builds a researcher study fixture.
 *
 * @param id - Study id.
 * @param batches - Batches of the study.
 * @returns The researcher study fixture.
 */
function makeStudy(
  id: string,
  batches: BatchInput[]
): ResearchStudyWithBatches {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id,
      status: 'active',
      title: `Study ${id}`
    },
    batches: batches.map(batch => ({
      ...batch,
      questionnaireIds: ['phq2']
    })),
    currentBatch: null,
    daysRemaining: 0
  };
}

describe('GetStartedCard', () => {
  it('renders the three steps and one action-variant Register study link', () => {
    render(<GetStartedCard />);

    const card = screen.getByTestId('get-started-card');
    expect(card.querySelectorAll('li')).toHaveLength(3);
    expect(card).toHaveTextContent('Register a study.');
    expect(card).toHaveTextContent('Set its batches.');
    expect(card).toHaveTextContent('Share the study link.');

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent('Register study');
    expect(links[0]).toHaveAttribute('href', '/research/register?page=title');
    expect(links[0]).toHaveClass('border-turquoise-deep');
  });
});

describe('AtAGlance', () => {
  it('shows open batches, participants and findings due with the first due link', () => {
    mockUseResearcherDashboard.mockReturnValue({
      data: { studies: [], totalParticipants: 42 },
      isLoading: false
    });

    const studies = [
      makeStudy('study-a', [
        { id: 'a-closed', start: '2026-01-01', end: '2026-01-31' },
        { id: 'a-open', start: '2026-02-01', end: '2026-02-28' }
      ]),
      makeStudy('study-b', [
        { id: 'b-open', start: '2026-02-05', end: '2026-03-05' }
      ])
    ];

    render(
      <AtAGlance
        studies={studies}
        practitionerId='practitioner-1'
        today='2026-02-10'
      />
    );

    expect(screen.getByTestId('glance-open-batches')).toHaveTextContent(
      'Open batches2'
    );
    expect(screen.getByTestId('glance-participants')).toHaveTextContent(
      'Participants42'
    );
    expect(screen.getByTestId('glance-findings-due')).toHaveTextContent(
      'Findings due1'
    );

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '#study-study-a');
    expect(mockUseResearcherDashboard).toHaveBeenCalledWith('practitioner-1');
  });

  it('links the findings-due stat to the first finding-due study', () => {
    mockUseResearcherDashboard.mockReturnValue({
      data: { studies: [], totalParticipants: 0 },
      isLoading: false
    });

    const studies = [
      makeStudy('study-a', [
        { id: 'a-open', start: '2026-02-01', end: '2026-02-28' }
      ]),
      makeStudy('study-b', [
        { id: 'b-closed', start: '2026-01-01', end: '2026-01-31' }
      ]),
      makeStudy('study-c', [
        { id: 'c-closed', start: '2026-01-01', end: '2026-01-31' }
      ])
    ];

    render(<AtAGlance studies={studies} today='2026-02-10' />);

    expect(screen.getByTestId('glance-findings-due')).toHaveTextContent(
      'Findings due2'
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '#study-study-b');
  });

  it('renders findings due as plain text when nothing is due', () => {
    mockUseResearcherDashboard.mockReturnValue({
      data: { studies: [], totalParticipants: 7 },
      isLoading: false
    });

    render(
      <AtAGlance
        studies={[
          makeStudy('study-a', [
            { id: 'a-open', start: '2026-02-01', end: '2026-02-28' }
          ])
        ]}
        today='2026-02-10'
      />
    );

    expect(screen.getByTestId('glance-findings-due')).toHaveTextContent(
      'Findings due0'
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
