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
    expect(within(score).getByText('5')).toHaveClass('text-3xl');
    expect(within(score).getByText('/27')).toHaveClass('text-sm');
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
