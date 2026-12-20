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
  it('keeps the plain-language summary in the DOM as visually hidden text', () => {
    mockUseResponseTrend.mockReturnValue({
      thisWeek: 11,
      lastWeek: 1,
      isPending: false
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

    const summary = screen.getByTestId('glance-summary');
    expect(summary).toHaveTextContent('2 batches open. 1 finding to write.');
    expect(summary).toHaveTextContent(
      `Closing next: Study study-a, Batch 2 · closes ${formatBatchDate('2026-02-28', 'id')} (18 days left).`
    );
    expect(summary).toHaveClass('sr-only');
    const thisWeek = screen.getByTestId('glance-this-week');
    expect(thisWeek).toHaveTextContent('This week11 responses');
    expect(within(thisWeek).getByTestId('glance-delta')).toHaveAttribute(
      'data-delta',
      'up'
    );
    expect(mockUseResponseTrend).toHaveBeenCalledWith(
      ['study-a', 'study-b'],
      '2026-02-10'
    );
  });

  it('renders a pulsing skeleton instead of zeros while the trend is pending', () => {
    mockUseResponseTrend.mockReturnValue({
      thisWeek: 0,
      lastWeek: 0,
      isPending: true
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

    const tile = screen.getByTestId('glance-this-week');
    expect(within(tile).getByTestId('glance-this-week-skeleton')).toHaveClass(
      'animate-pulse'
    );
    expect(tile).not.toHaveTextContent('No responses yet');
    expect(within(tile).queryByTestId('glance-delta')).not.toBeInTheDocument();
  });

  it('renders findings as a quiet cell with a due pill and oldest study title', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 4, lastWeek: 6 });

    const studies = [
      makeStudy('study-a', [
        { id: 'a-open', start: '2026-02-01', end: '2026-02-28' }
      ]),
      makeStudy('study-b', [
        { id: 'b-closed', start: '2026-01-01', end: '2026-01-15' }
      ]),
      makeStudy('study-c', [
        { id: 'c-closed', start: '2026-01-01', end: '2026-01-31' }
      ])
    ];

    render(<AtAGlance studies={studies} today='2026-02-10' />);

    const tile = screen.getByTestId('glance-findings');
    expect(tile).toHaveTextContent('Findings to write2');
    expect(tile).toHaveAttribute('data-status', 'due');
    expect(tile).not.toHaveClass('bg-accent');
    expect(tile).not.toHaveClass('ring-2');
    const pill = within(tile).getByTestId('study-status-chip');
    expect(pill).toHaveTextContent('Finding due');
    expect(pill).toHaveClass('ring-1', 'ring-turquoise-deep');
    expect(within(tile).getByTestId('glance-study-title')).toHaveTextContent(
      'Oldest: Study study-b'
    );
    expect(tile).toHaveTextContent(
      `Batch 1 · closed ${formatBatchDate('2026-01-15', 'id')}`
    );
    expect(within(tile).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByTestId('glance-this-week')).not.toHaveClass('bg-accent');
    expect(screen.getByTestId('glance-closing-next')).not.toHaveClass(
      'bg-accent'
    );
  });

  it('shows the days left with a titled study and batch-close meta line for the soonest open batch', () => {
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
    expect(screen.getByTestId('glance-closing-next-value')).toHaveTextContent(
      '4 days left'
    );
    expect(within(tile).getByTestId('glance-study-title')).toHaveTextContent(
      'Study study-a'
    );
    expect(tile).toHaveTextContent(
      `Batch 1 · closes ${formatBatchDate('2026-02-14', 'id')}`
    );
  });

  it('shows closes today when the open batch ends on the reference date', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 2, lastWeek: 2 });

    render(
      <AtAGlance
        studies={[
          makeStudy('study-a', [
            { id: 'a-open', start: '2026-02-01', end: '2026-02-10' }
          ])
        ]}
        today='2026-02-10'
      />
    );

    expect(screen.getByTestId('glance-closing-next-value')).toHaveTextContent(
      'Closes today'
    );
  });

  it('shows nothing open with the upcoming study title and opening date', () => {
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
    expect(within(tile).getByTestId('glance-study-title')).toHaveTextContent(
      'Study study-a'
    );
    expect(tile).toHaveTextContent(
      `Batch 1 opens ${formatBatchDate('2026-03-01', 'id')}`
    );
  });

  it('shows all caught up without an accent fill or action link when nothing is owed', () => {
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
    expect(tile).toHaveAttribute('data-status', 'clear');
    expect(tile).not.toHaveClass('bg-accent');
    expect(within(tile).queryByRole('link')).not.toBeInTheDocument();
  });

  it('shows a down or unchanged delta marker to match this week against last week', () => {
    mockUseResponseTrend.mockReturnValue({ thisWeek: 4, lastWeek: 6 });

    const studies = [
      makeStudy('study-a', [
        { id: 'a-open', start: '2026-02-01', end: '2026-02-28' }
      ])
    ];

    const { rerender } = render(
      <AtAGlance studies={studies} today='2026-02-10' />
    );

    expect(screen.getByTestId('glance-delta')).toHaveAttribute(
      'data-delta',
      'down'
    );

    mockUseResponseTrend.mockReturnValue({ thisWeek: 4, lastWeek: 4 });
    rerender(<AtAGlance studies={studies} today='2026-02-10' />);

    expect(screen.getByTestId('glance-delta')).toHaveAttribute(
      'data-delta',
      'same'
    );
  });

  it('renders muted values when no responses or no open batch', () => {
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

    const thisWeekValue = screen.getByTestId('glance-this-week-value');
    expect(thisWeekValue).toHaveTextContent('No responses yet');
    expect(thisWeekValue).toHaveClass('text-muted-foreground');
    expect(thisWeekValue).not.toHaveClass('font-bold');

    const closingValue = screen.getByTestId('glance-closing-next-value');
    expect(closingValue).toHaveTextContent('Nothing open');
    expect(closingValue).toHaveClass('text-muted-foreground');
    expect(closingValue).not.toHaveClass('font-bold');
  });

  it('renders one sparkline bar per weekly bucket from the trend batch', () => {
    mockUseResponseTrend.mockReturnValue({
      thisWeek: 8,
      lastWeek: 7,
      weekly: [8, 7, 6, 5, 4, 3, 2, 1],
      isPending: false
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

    const tile = screen.getByTestId('glance-this-week');
    const bars = within(tile).getAllByTestId('glance-sparkline-bar');
    expect(bars).toHaveLength(8);
    expect(bars.map(bar => bar.getAttribute('data-value'))).toEqual([
      '8',
      '7',
      '6',
      '5',
      '4',
      '3',
      '2',
      '1'
    ]);
  });

  it('hides the sparkline but keeps the delta chip when fewer than two weeks have responses', () => {
    mockUseResponseTrend.mockReturnValue({
      thisWeek: 3,
      lastWeek: 0,
      weekly: [3, 0, 0, 0, 0, 0, 0, 0],
      isPending: false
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

    expect(screen.queryByTestId('glance-sparkline')).not.toBeInTheDocument();
    expect(screen.getByTestId('glance-delta')).toHaveAttribute(
      'data-delta',
      'up'
    );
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
