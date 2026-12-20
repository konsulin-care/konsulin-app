import { fireEvent, render, screen, within } from '@testing-library/react';
import type { QuestionnaireResponse } from 'fhir/r4';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  const { default: interpretation } =
    await import('@/messages/en/interpretation.json');
  const base = createUseTranslationsMock();

  /** Resolves a dotted key against the interpretation message tree. */
  const readKey = (key: string): string => {
    let node: unknown = interpretation;
    for (const part of key.split('.')) {
      if (!node || typeof node !== 'object') return key;
      node = (node as Record<string, unknown>)[part];
    }
    return typeof node === 'string' ? node : key;
  };

  return {
    useTranslations: (namespace?: string) => {
      const translate = base(namespace);
      return namespace === 'interpretation' ? readKey : translate;
    }
  };
});

import { INSTRUMENT_SYSTEM } from '@/lib/interpretation';
import type { TrendRow } from '@/utils/fhir/report';
import type { ScoreDimension } from '@/utils/fhir/scores';

import { ResultCard, type ResultCardProps } from '../result-card';

const PHQ_9 = { system: INSTRUMENT_SYSTEM, code: 'phq-9' } as const;

/**
 * Builds a response with score-dimension items and optional signal items.
 *
 * @param value - Raw total score.
 * @param signals - Optional signal values keyed by linkId.
 * @returns A minimal completed QuestionnaireResponse.
 */
function makeResponse(
  value: number,
  signals: ReadonlyArray<{ linkId: string; value: number }> = []
): QuestionnaireResponse {
  return {
    resourceType: 'QuestionnaireResponse',
    status: 'completed',
    item: [
      {
        linkId: 'interpretation',
        item: [
          {
            linkId: 'score-dimension',
            item: [
              { linkId: 'reference', answer: [{ valueInteger: 27 }] },
              { linkId: 'total', answer: [{ valueInteger: value }] }
            ]
          },
          {
            linkId: 'signal',
            item: signals.map(signal => ({
              linkId: signal.linkId,
              answer: [{ valueInteger: signal.value }]
            }))
          }
        ]
      }
    ]
  };
}

/** Builds a two-dimension response used by the compact row tests. */
function makeMultiResponse(): QuestionnaireResponse {
  return {
    resourceType: 'QuestionnaireResponse',
    status: 'completed',
    item: [
      {
        linkId: 'interpretation',
        item: [
          {
            linkId: 'score-dimension',
            item: [
              { linkId: 'reference', answer: [{ valueInteger: 27 }] },
              {
                linkId: 'anxiety',
                text: 'Anxiety',
                answer: [{ valueInteger: 5 }]
              },
              {
                linkId: 'depression',
                text: 'Depression',
                answer: [{ valueInteger: 8 }]
              }
            ]
          }
        ]
      }
    ]
  };
}

/** Builds a dimension fixture for a trend row. */
function trendDimension(
  linkId: string,
  name: string,
  raw: number
): ScoreDimension {
  return {
    linkId,
    name,
    score: raw / 27,
    percentage: Math.round((raw / 27) * 100),
    raw,
    reference: 27
  };
}

/** Two chronological trend rows for the same two dimensions. */
const TREND_ROWS: TrendRow[] = [
  {
    batchId: 'b1',
    label: 'Batch 1 (Aug)',
    dimensions: [
      trendDimension('anxiety', 'Anxiety', 4),
      trendDimension('depression', 'Depression', 6)
    ]
  },
  {
    batchId: 'b2',
    label: 'Batch 2 (Sep)',
    dimensions: [
      trendDimension('anxiety', 'Anxiety', 5),
      trendDimension('depression', 'Depression', 8)
    ]
  }
];

/** Builds result-card props with a known PHQ-9 instrument. */
function makeProps(overrides: Partial<ResultCardProps> = {}): ResultCardProps {
  return {
    questionnaireId: 'phq-9',
    title: 'PHQ-9',
    response: makeResponse(5),
    instrument: PHQ_9,
    trend: { kind: 'none' },
    ...overrides
  };
}

describe('ResultCard', () => {
  it('renders the score as a large raw number and a small reference without "of"', () => {
    render(<ResultCard {...makeProps()} />);

    const score = screen.getByTestId('report-result-score');
    expect(score).toHaveTextContent('5/27');
    expect(score).not.toHaveTextContent(/of/);
    expect(within(score).getByText('5')).toHaveClass(
      'text-metric',
      'tabular-nums'
    );
    expect(within(score).getByText('5')).not.toHaveClass('text-3xl');
    expect(within(score).getByText('5')).not.toHaveClass('font-bold');
    expect(within(score).getByText('/27')).toHaveClass('text-sm');
    const titleHeading = screen.getByRole('heading', {
      level: 3,
      name: 'PHQ-9'
    });
    expect(titleHeading).toHaveClass('text-card-title-sm');
    expect(titleHeading).not.toHaveClass('text-sm');
    expect(titleHeading).not.toHaveClass('font-bold');
  });

  it('reveals the band body only after toggling "What this means"', () => {
    render(<ResultCard {...makeProps()} />);

    expect(screen.getByText('Mild symptoms')).toBeInTheDocument();
    expect(screen.queryByText(/some days of low mood or tiredness/)).toBeNull();

    const toggle = screen.getByRole('button', { name: 'What this means' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(
      screen.getByText(/some days of low mood or tiredness/)
    ).toBeInTheDocument();
  });

  it('renders one compact row per dimension with raw/reference', () => {
    render(<ResultCard {...makeProps({ response: makeMultiResponse() })} />);

    const rows = screen.getAllByTestId('report-dimension-row');
    expect(rows).toHaveLength(2);

    const first = rows[0] as HTMLElement;
    expect(within(first).getByText('Anxiety')).toHaveClass('text-xs');
    expect(
      within(first).getByTestId('report-dimension-value')
    ).toHaveTextContent('5/27');
    expect(within(first).getByTestId('score-gauge')).toBeInTheDocument();

    const second = rows[1] as HTMLElement;
    expect(within(second).getByText('Depression')).toHaveClass('text-xs');
    expect(
      within(second).getByTestId('report-dimension-value')
    ).toHaveTextContent('8/27');
  });

  it('shows the history toggle only for a trend and reveals the table', () => {
    const { rerender } = render(<ResultCard {...makeProps()} />);
    expect(screen.queryByTestId('report-history-toggle')).toBeNull();

    rerender(
      <ResultCard
        {...makeProps({
          response: makeMultiResponse(),
          trend: { kind: 'trend', rows: TREND_ROWS }
        })}
      />
    );

    const toggle = screen.getByTestId('report-history-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Show history');
    expect(screen.queryByTestId('dimension-history')).toBeNull();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Hide history');
    expect(screen.getByTestId('dimension-history')).toBeInTheDocument();
  });

  it('shows a neutral delta against the previous trend row', () => {
    render(
      <ResultCard
        {...makeProps({
          response: makeMultiResponse(),
          trend: { kind: 'trend', rows: TREND_ROWS }
        })}
      />
    );

    const anxiety = screen
      .getAllByTestId('report-dimension-row')
      .find(row => row.dataset.linkId === 'anxiety');
    if (!anxiety) throw new Error('Anxiety row missing');
    const delta = within(anxiety).getByTestId('report-dimension-delta');
    expect(delta).toHaveAttribute('data-direction', 'up');
    expect(delta).toHaveAttribute('role', 'img');
  });

  it('shows the baseline chip with and without a comparison batch', () => {
    const { rerender } = render(
      <ResultCard
        {...makeProps({
          trend: { kind: 'baseline' },
          baselineCompareLabel: 'Batch 2 (Sep)'
        })}
      />
    );

    expect(screen.getByTestId('report-baseline-chip')).toHaveTextContent(
      'Baseline · compared in Batch 2 (Sep)'
    );
    expect(screen.getByTestId('report-baseline-chip')).toHaveClass(
      'w-fit',
      'bg-muted',
      'text-charcoal-700'
    );

    rerender(<ResultCard {...makeProps({ trend: { kind: 'baseline' } })} />);

    expect(screen.getByTestId('report-baseline-chip')).toHaveTextContent(
      'Baseline'
    );
  });

  it('renders interpretation flags as an alert before the score', () => {
    render(
      <ResultCard
        {...makeProps({
          response: makeResponse(5, [{ linkId: 'self-harm', value: 2 }])
        })}
      />
    );

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('You deserve support');

    const score = screen.getByTestId('report-result-score');
    expect(
      alert.compareDocumentPosition(score) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
  });
});
