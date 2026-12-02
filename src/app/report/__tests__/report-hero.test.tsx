import { render, screen } from '@testing-library/react';
import type { QuestionnaireResponse } from 'fhir/r4';
import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: ReactElement }) => (
    <a href={href}>{children}</a>
  )
}));

import { scanSource } from '@/styles/__tests__/raw-color-scan';
import type { ResearchBatch } from '@/utils/fhir/research';

import { completedBatchSummary } from '../batch-meta';
import { ReportHero, type ReportHeroProps } from '../report-hero';

const DURATIONS = new Map<string, number | null>([
  ['phq2', 8],
  ['ocean', 15]
]);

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
  questionnaireIds: ['phq2', 'ocean']
};

/** Minimal completed response pointing at a bare questionnaire id. */
function makeResponse(
  id: string,
  questionnaire: string,
  authored: string
): QuestionnaireResponse {
  return {
    resourceType: 'QuestionnaireResponse',
    id,
    questionnaire: `Questionnaire/${questionnaire}`,
    status: 'completed',
    authored,
    item: []
  };
}

/** Default hero props: no completion flag, two batches, both participated. */
function makeProps(overrides: Partial<ReportHeroProps> = {}): ReportHeroProps {
  return {
    studyId: 'study1',
    studyTitle: 'Mental Health Survey',
    completed: false,
    today: '2026-09-10',
    batches: [AUGUST_BATCH, SEPTEMBER_BATCH],
    buckets: new Map<string, QuestionnaireResponse[]>([
      ['b1', [makeResponse('r1', 'phq2', '2026-08-15')]],
      ['b2', [makeResponse('r2', 'phq2', '2026-09-10')]]
    ]),
    durationByQuestionnaire: DURATIONS,
    totalXp: 0,
    isPatient: true,
    latestBatchByQuestionnaire: new Map<string, string>(),
    ...overrides
  };
}

describe('ReportHero', () => {
  it('shows the full study title linked to the study page', () => {
    render(<ReportHero {...makeProps()} />);
    const title = screen.getByTestId('report-study-title');
    expect(title).toHaveTextContent('Mental Health Survey');
    expect(title).toHaveClass('line-clamp-2');
    expect(screen.getByRole('link')).toHaveAttribute(
      'href',
      '/study?id=study1'
    );
  });

  it('renders the participated batch status line with its latest date', () => {
    render(<ReportHero {...makeProps()} />);
    expect(screen.getByTestId('report-status-line')).toHaveTextContent(
      'Batch 2 of 2 completed · 10 Sep 2026'
    );
    expect(screen.queryByTestId('report-thanks')).toBeNull();
  });

  it('renders the thanks line only with the completed flag and no baseline note', () => {
    const { rerender } = render(<ReportHero {...makeProps()} />);
    expect(screen.queryByTestId('report-thanks')).toBeNull();

    rerender(<ReportHero {...makeProps({ completed: true })} />);
    expect(screen.getByTestId('report-thanks')).toHaveTextContent(
      'Thank you for completing Batch 2.'
    );
    expect(screen.queryByTestId('report-hero-baseline-note')).toBeNull();
  });

  it('renders no baseline note when a card is a baseline', () => {
    render(
      <ReportHero
        {...makeProps({
          buckets: new Map<string, QuestionnaireResponse[]>([
            ['b1', [makeResponse('r1', 'phq2', '2026-08-15')]]
          ]),
          latestBatchByQuestionnaire: new Map<string, string>([['phq2', 'b1']])
        })}
      />
    );
    expect(screen.queryByTestId('report-hero-baseline-note')).toBeNull();
  });

  it('renders the hero with design tokens only', () => {
    render(<ReportHero {...makeProps()} />);
    const hero = screen.getByTestId('report-hero');
    const classes = [hero, ...hero.querySelectorAll('*')]
      .map(node => node.getAttribute('class') ?? '')
      .join(' ');
    expect(scanSource(classes)).toEqual([]);
  });
});

describe('completedBatchSummary', () => {
  it('picks the participated batch containing today with its index', () => {
    const summary = completedBatchSummary(
      [AUGUST_BATCH, SEPTEMBER_BATCH],
      ['b1', 'b2'],
      '2026-09-15'
    );
    expect(summary?.batch.id).toBe('b2');
    expect(summary?.index).toBe(2);
  });

  it('falls back to the latest participated batch when today is outside', () => {
    const summary = completedBatchSummary(
      [AUGUST_BATCH, SEPTEMBER_BATCH],
      ['b1', 'b2'],
      '2026-10-15'
    );
    expect(summary?.batch.id).toBe('b2');
    expect(summary?.index).toBe(2);
  });

  it('ignores a batch containing today when it was not participated', () => {
    const summary = completedBatchSummary(
      [AUGUST_BATCH, SEPTEMBER_BATCH],
      ['b1'],
      '2026-09-15'
    );
    expect(summary?.batch.id).toBe('b1');
    expect(summary?.index).toBe(1);
  });

  it('returns null when no batch was participated', () => {
    expect(
      completedBatchSummary([AUGUST_BATCH, SEPTEMBER_BATCH], [], '2026-09-15')
    ).toBeNull();
  });
});
