import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { FhirExtensionUrls } from '@/utils/fhir/extensions';
import type { ResearchBatch } from '@/utils/fhir/research';
import { setResearchTarget } from '@/utils/fhir/research-target';
import { formatBatchDate } from '@/utils/format-batch-date';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Annotation, Extension } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchTimeline from '../batch-timeline';

const { mockUseBatchCounts, mockUseStudyParticipantCount, mockLocale } =
  vi.hoisted(() => ({
    mockUseBatchCounts: vi.fn(),
    mockUseStudyParticipantCount: vi.fn(),
    mockLocale: { current: 'en' as 'en' | 'id' }
  }));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/lib/locale', () => ({ useLocale: () => mockLocale.current }));

vi.mock('@/services/api/research-counts', () => ({
  useBatchCounts: (batchId?: string) => mockUseBatchCounts(batchId),
  useStudyParticipantCount: (studyId?: string) =>
    mockUseStudyParticipantCount(studyId)
}));

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn() }
}));

vi.mock('@/services/api/research-findings', () => {
  class TestStudyConflictError extends Error {}
  return {
    StudyConflictError: TestStudyConflictError,
    usePostFinding: () => ({ mutate: vi.fn(), isPending: false })
  };
});

const TODAY = '2026-02-10';

/**
 * Builds the expected period label with the intl date range formatter.
 *
 * @param locale - Intl locale tag.
 * @param start - Inclusive period start.
 * @param end - Inclusive period end.
 * @returns The formatted date range.
 */
function expectedPeriod(locale: string, start: Date, end: Date): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  }).formatRange(start, end);
}

/** Responses and completions per batch fixture. */
const COUNTS: Record<string, { responses: number; completions: number }> = {
  'batch-1': { responses: 7, completions: 5 },
  'batch-2': { responses: 3, completions: 2 }
};

/** Builds a batch window fixture. */
function batch(id: string, start: string, end: string): ResearchBatch {
  return { id, start, end, questionnaireIds: ['phq2'] };
}

/** Builds a note mapped to a batch. */
function batchNote(
  batchId: string,
  text: string,
  time: string,
  edited: boolean
): Annotation {
  const extension: Extension[] = [
    {
      url: FhirExtensionUrls.findingBatch,
      valueReference: { reference: `PlanDefinition/${batchId}` }
    }
  ];
  if (edited) {
    extension.push({
      url: FhirExtensionUrls.findingEdited,
      valueBoolean: true
    });
  }
  return { text, time, extension };
}

/** Builds a legacy note without a batch mapping. */
function legacyNote(text: string, time: string): Annotation {
  return { text, time };
}

/**
 * Builds a study with a closed batch that has an edited finding, an open batch
 * without one, an upcoming batch, and one legacy note.
 *
 * @returns The study fixture.
 */
function makeStudy(): ResearchStudyWithBatches {
  const closed = batch('batch-1', '2026-01-01', '2026-01-31');
  const open = batch('batch-2', '2026-02-01', '2026-02-28');
  const upcoming = batch('batch-3', '2026-03-01', '2026-03-31');
  const study = setResearchTarget(
    {
      resourceType: 'ResearchStudy',
      id: 'study-1',
      status: 'active',
      title: 'Sleep and Mood',
      note: [
        batchNote(
          'batch-1',
          '**Improved** sleep',
          '2026-02-01T10:00:00Z',
          true
        ),
        legacyNote('General note', '2026-01-15')
      ]
    },
    100
  );
  return {
    study,
    batches: [closed, open, upcoming],
    currentBatch: open,
    daysRemaining: 18
  };
}

describe('BatchTimeline', () => {
  beforeEach(() => {
    mockLocale.current = 'en';
    mockUseBatchCounts.mockImplementation((batchId?: string) => {
      const counts = batchId ? COUNTS[batchId] : undefined;
      return counts ?? { responses: 0, completions: 0 };
    });
    mockUseStudyParticipantCount.mockReturnValue({ data: 42 });
  });

  it('renders one row per batch with its number, range, state and responses', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const rows = screen.getAllByTestId('timeline-batch');
    expect(rows).toHaveLength(3);

    expect(rows[0]).toHaveAttribute('data-batch-id', 'batch-1');
    expect(rows[0]).toHaveAttribute('data-state', 'closed');
    expect(rows[0]).toHaveTextContent('Batch 1');
    expect(rows[0]).toHaveTextContent(
      expectedPeriod('en-GB', new Date(2026, 0, 1), new Date(2026, 0, 31)),
      { normalizeWhitespace: false }
    );
    expect(rows[0]).toHaveTextContent('Closed');
    expect(within(rows[0]).getByTestId('timeline-responses')).toHaveTextContent(
      '7 responses · 5 finished'
    );

    expect(rows[1]).toHaveAttribute('data-state', 'open');
    expect(rows[1]).toHaveTextContent('Batch 2');
    expect(rows[1]).toHaveTextContent('Open');
    expect(within(rows[1]).getByTestId('timeline-responses')).toHaveTextContent(
      '3 responses · 2 finished'
    );

    expect(rows[2]).toHaveAttribute('data-state', 'upcoming');
    expect(rows[2]).toHaveTextContent('Upcoming');
    expect(within(rows[2]).queryByTestId('timeline-responses')).toBeNull();
  });

  it('formats the batch period for the active locale', () => {
    mockLocale.current = 'id';
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    expect(screen.getAllByTestId('timeline-batch')[0]).toHaveTextContent(
      expectedPeriod('id-ID', new Date(2026, 0, 1), new Date(2026, 0, 31)),
      { normalizeWhitespace: false }
    );
  });

  it('renders the summary strip with study-wide participants, batch count and findings', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    expect(mockUseStudyParticipantCount).toHaveBeenCalledWith('study-1');
    const summary = screen.getByTestId('timeline-summary');
    expect(summary).toHaveTextContent('42 of 100 participants');
    expect(summary).toHaveTextContent('3 batches');
    expect(summary).toHaveTextContent('Findings 1 of 3');
    expect(screen.getByText('Batches')).toBeInTheDocument();
  });

  it('keeps the study-wide count when no batch is open', () => {
    const study = makeStudy();
    render(
      <BatchTimeline
        study={{ ...study, batches: study.batches.slice(0, 2) }}
        today='2026-03-10'
      />
    );

    expect(mockUseStudyParticipantCount).toHaveBeenCalledWith('study-1');
    expect(screen.getByTestId('timeline-summary')).toHaveTextContent(
      '42 of 100 participants'
    );
  });

  it('renders zero participants when the study-wide count is unavailable', () => {
    mockUseStudyParticipantCount.mockReturnValue({ data: undefined });

    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    expect(screen.getByTestId('timeline-summary')).toHaveTextContent(
      '0 of 100 participants'
    );
  });

  it('uses the singular batch count for a single batch', () => {
    const study = makeStudy();
    render(
      <BatchTimeline
        study={{ ...study, batches: study.batches.slice(2) }}
        today={TODAY}
      />
    );

    expect(screen.getByTestId('timeline-batch-count')).toHaveTextContent(
      '1 batch'
    );
  });

  it('renders a batch finding as markdown with its edit time and an edit button', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const row = screen.getAllByTestId('timeline-batch')[0];
    const finding = within(row).getByTestId('timeline-finding');
    expect(finding.querySelector('strong')).toHaveTextContent('Improved');
    expect(row).toHaveTextContent(
      `Edited at ${formatBatchDate('2026-02-01T10:00:00Z', 'en')}`
    );
    expect(within(row).queryByRole('textbox')).toBeNull();
    expect(
      within(row).getByRole('button', { name: 'Edit finding' })
    ).toBeInTheDocument();
  });

  it('swaps in the composer prefilled with the existing finding on edit', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const row = screen.getAllByTestId('timeline-batch')[0];
    fireEvent.click(within(row).getByRole('button', { name: 'Edit finding' }));

    const textbox = within(row).getByRole('textbox');
    expect(textbox).toHaveValue('**Improved** sleep');
    expect(within(row).queryByTestId('timeline-finding')).toBeNull();
    expect(
      within(row).queryByRole('button', { name: 'Edit finding' })
    ).toBeNull();
  });

  it('renders the inline composer for closed and open batches without a finding', () => {
    const study = makeStudy();
    const withoutFinding: ResearchStudyWithBatches = {
      ...study,
      study: { ...study.study, note: [] }
    };
    render(<BatchTimeline study={withoutFinding} today={TODAY} />);

    const rows = screen.getAllByTestId('timeline-batch');
    for (const row of rows.slice(0, 2)) {
      expect(row).toHaveTextContent('No finding yet');
      expect(within(row).getByRole('textbox')).toBeInTheDocument();
      expect(
        within(row).getByRole('button', { name: 'Save finding' })
      ).toBeInTheDocument();
    }
  });

  it('renders no composer for an upcoming batch', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const row = screen.getAllByTestId('timeline-batch')[2];
    expect(row).toHaveTextContent('No finding yet');
    expect(within(row).queryByRole('textbox')).toBeNull();
    expect(within(row).queryAllByRole('button')).toHaveLength(0);
  });

  it('lists legacy findings without a batch under General', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const general = screen.getByTestId('timeline-general');
    expect(within(general).getByText('General')).toBeInTheDocument();
    expect(general).toHaveTextContent('General note');
    expect(general).toHaveTextContent(
      `Posted ${formatBatchDate('2026-01-15', 'en')}`
    );
    expect(within(general).queryAllByRole('button')).toHaveLength(0);
  });
});
