import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

import type { TrendRow } from '@/utils/fhir/report';
import type { ScoreDimension } from '@/utils/fhir/scores';

import { DimensionHistory } from '../dimension-history';

/** Builds a dimension score fixture. */
function dimension(name: string, raw: number, reference = 30): ScoreDimension {
  return {
    linkId: name.toLowerCase(),
    name,
    score: raw / reference,
    percentage: Math.round((raw / reference) * 100),
    raw,
    reference
  };
}

const ROWS: TrendRow[] = [
  {
    batchId: 'b1',
    label: 'Batch 1 (Aug)',
    dimensions: [
      dimension('Anxiety', 5),
      dimension('Depression', 8),
      dimension('Sleep', 3, 10)
    ]
  },
  {
    batchId: 'b2',
    label: 'Batch 2 (Sep)',
    dimensions: [dimension('Anxiety', 7), dimension('Depression', 6)]
  },
  {
    batchId: 'b3',
    label: 'Batch 3 (Oct)',
    dimensions: [
      dimension('Anxiety', 7),
      dimension('Depression', 9),
      dimension('Sleep', 4, 10)
    ]
  }
];

describe('DimensionHistory', () => {
  it('renders one column per batch and one row per dimension name', () => {
    render(<DimensionHistory rows={ROWS} />);

    const table = screen.getByTestId('dimension-history');
    const headerCells = within(table).getAllByRole('columnheader');
    expect(headerCells).toHaveLength(ROWS.length + 1);
    expect(headerCells[1]).toHaveTextContent('Batch 1 (Aug)');
    expect(headerCells[2]).toHaveTextContent('Batch 2 (Sep)');
    expect(headerCells[3]).toHaveTextContent('Batch 3 (Oct)');

    const rowHeaders = within(table).getAllByRole('rowheader');
    expect(rowHeaders).toHaveLength(3);
    expect(rowHeaders.map(cell => cell.textContent)).toEqual([
      'Anxiety',
      'Depression',
      'Sleep'
    ]);
  });

  it('adds a neutral delta glyph from the second batch on', () => {
    render(<DimensionHistory rows={ROWS} />);

    const anxietyRow = screen.getByText('Anxiety').closest('tr');
    if (!anxietyRow) throw new Error('Anxiety row missing');
    const cells = within(anxietyRow).getAllByRole('cell');

    expect(
      within(cells[0] as HTMLElement).queryByTestId('history-delta')
    ).toBeNull();

    const upDelta = within(cells[1] as HTMLElement).getByTestId(
      'history-delta'
    );
    expect(upDelta).toHaveAttribute('data-direction', 'up');
    expect(upDelta).toHaveAttribute('role', 'img');

    const sameDelta = within(cells[2] as HTMLElement).getByTestId(
      'history-delta'
    );
    expect(sameDelta).toHaveAttribute('data-direction', 'same');

    const depressionRow = screen.getByText('Depression').closest('tr');
    if (!depressionRow) throw new Error('Depression row missing');
    const depressionCells = within(depressionRow).getAllByRole('cell');
    expect(
      within(depressionCells[1] as HTMLElement).getByTestId('history-delta')
    ).toHaveAttribute('data-direction', 'down');
  });

  it('shows an em dash when a batch lacks the dimension', () => {
    render(<DimensionHistory rows={ROWS} />);

    const sleepRow = screen.getByText('Sleep').closest('tr');
    if (!sleepRow) throw new Error('Sleep row missing');
    const cells = within(sleepRow).getAllByRole('cell');

    expect(cells[0]).toHaveTextContent('3/10');
    expect(cells[1]).toHaveTextContent('—');
    expect(
      within(cells[1] as HTMLElement).queryByTestId('history-delta')
    ).toBeNull();
    expect(cells[2]).toHaveTextContent('4/10');
  });
});
