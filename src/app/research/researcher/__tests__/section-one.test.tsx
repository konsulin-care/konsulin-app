import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { formatBatchDate } from '@/utils/format-batch-date';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import AtAGlance from '../at-a-glance';
import GetStartedCard from '../get-started-card';

const { mockUseResponseTrend } = vi.hoisted(() => ({
  mockUseResponseTrend: vi.fn()
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/services/api/research-counts', () => ({
  useResponseTrend: (studyIds: string[], today: string) =>
    mockUseResponseTrend(studyIds, today)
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
  it('summarizes open batches and findings due, with the first due link', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 11, lastWeek: 1 });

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

    expect(screen.getByTestId('glance-summary')).toHaveTextContent(
      '2 batches open. 1 finding to write.'
    );
    expect(screen.getByTestId('glance-this-week')).toHaveTextContent(
      'This week11 responses+10 from last week'
    );

    const link = screen.getByRole('link');
    expect(link).toHaveAttribute('href', '#study-study-a');
    expect(mockUseResponseTrend).toHaveBeenCalledWith(
      ['study-a', 'study-b'],
      '2026-02-10'
    );
  });

  it('links the findings tile to the oldest study owing a finding', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 4, lastWeek: 6 });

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

    expect(screen.getByTestId('glance-summary')).toHaveTextContent(
      '1 batch open. 2 findings to write.'
    );
    expect(screen.getByTestId('glance-this-week')).toHaveTextContent(
      '-2 from last week'
    );
    expect(screen.getByRole('link')).toHaveAttribute('href', '#study-study-b');
  });

  it('shows the closing date and days left for the soonest open batch', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 2, lastWeek: 2 });

    render(
      <AtAGlance
        studies={[
          makeStudy('study-a', [
            { id: 'a-open', start: '2026-02-01', end: '2026-02-14' }
          ])
        ]}
        today='2026-02-10'
      />
    );

    const tile = screen.getByTestId('glance-closing-next');
    expect(tile).toHaveTextContent(formatBatchDate('2026-02-14', 'id'));
    expect(tile).toHaveTextContent('4 days left · Study study-a');
  });

  it('shows nothing open and the next opening date when no batch is open', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 0, lastWeek: 0 });

    render(
      <AtAGlance
        studies={[
          makeStudy('study-a', [
            { id: 'a-upcoming', start: '2026-03-01', end: '2026-03-20' }
          ])
        ]}
        today='2026-02-10'
      />
    );

    const tile = screen.getByTestId('glance-closing-next');
    expect(tile).toHaveTextContent('Nothing open');
    expect(tile).toHaveTextContent(
      `Next opens ${formatBatchDate('2026-03-01', 'id')}`
    );
  });

  it('shows the oldest owed batch with an accent fill and a study link', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 3, lastWeek: 3 });

    const studies = [
      makeStudy('study-a', [
        { id: 'a-closed', start: '2026-01-01', end: '2026-01-15' }
      ]),
      makeStudy('study-b', [
        { id: 'b-open', start: '2026-02-01', end: '2026-02-28' }
      ])
    ];

    render(<AtAGlance studies={studies} today='2026-02-10' />);

    const tile = screen.getByTestId('glance-findings');
    expect(tile).toHaveTextContent('1');
    expect(tile).toHaveTextContent(
      `Oldest: Batch 1, closed ${formatBatchDate('2026-01-15', 'id')}`
    );
    expect(tile).toHaveClass('bg-accent');
    expect(within(tile).getByRole('link')).toHaveAttribute(
      'href',
      '#study-study-a'
    );
  });

  it('shows all caught up without an accent fill when nothing is owed', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 1, lastWeek: 1 });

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

    const tile = screen.getByTestId('glance-findings');
    expect(tile).toHaveTextContent('All caught up');
    expect(tile).not.toHaveClass('bg-accent');
  });

  it('shows no responses when both weeks are zero', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 0, lastWeek: 0 });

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

    const tile = screen.getByTestId('glance-this-week');
    expect(tile).toHaveTextContent('No responses yet');
    expect(tile).not.toHaveTextContent('0 responses');
    expect(screen.getByTestId('glance-summary')).toHaveTextContent(
      '1 batch open. No findings to write.'
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
