import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import { FhirExtensionUrls } from '@/utils/fhir/extensions';
import type { ResearchBatch } from '@/utils/fhir/research';
import { setResearchTarget } from '@/utils/fhir/research-target';
import { appendFinding } from '@/utils/fhir/study-findings';
import { formatBatchDate } from '@/utils/format-batch-date';
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { Annotation, Extension } from 'fhir/r4';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchTimeline from '../batch-timeline';

const {
  mockMutate,
  mockUseManageStudyCounts,
  mockUsePractitionerPhotos,
  mockTitleMap,
  mockLocale
} = vi.hoisted(() => ({
  mockMutate: vi.fn(),
  mockUseManageStudyCounts: vi.fn(),
  mockUsePractitionerPhotos: vi.fn(),
  mockTitleMap: new Map<string, { title: string; durationMinutes: null }>(),
  mockLocale: { current: 'en' as 'en' | 'id' }
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/lib/locale', () => ({ useLocale: () => mockLocale.current }));

vi.mock('@/services/api/research-counts', () => ({
  useManageStudyCounts: (
    studyId: string | undefined,
    batches: readonly { id: string; start: string }[],
    today: string
  ) => mockUseManageStudyCounts(studyId, batches, today)
}));

vi.mock('@/services/api/questionnaire-info', () => ({
  useQuestionnaireTitles: () => ({ data: mockTitleMap })
}));

vi.mock('@/services/api/practitioner-photos', () => ({
  usePractitionerPhotos: (references: string[]) =>
    mockUsePractitionerPhotos(references)
}));

vi.mock('next/image', async () => {
  const { createNextImageMock } = await import('@/__tests__/mocks/next-image');
  return createNextImageMock();
});

vi.mock('react-toastify', () => ({
  toast: { success: vi.fn() }
}));

vi.mock('@/services/api/research-findings', () => {
  class TestStudyConflictError extends Error {}
  return {
    StudyConflictError: TestStudyConflictError,
    usePostFinding: () => ({ mutate: mockMutate, isPending: false })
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
  'batch-2': { responses: 3, completions: 2 },
  'batch-3': { responses: 0, completions: 0 }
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
  author: string,
  display: string
): Annotation {
  const extension: Extension[] = [
    {
      url: FhirExtensionUrls.findingBatch,
      valueReference: { reference: `PlanDefinition/${batchId}` }
    }
  ];
  return {
    text,
    time,
    authorReference: { reference: author, display },
    extension
  };
}

/** Builds a legacy note without a batch mapping. */
function legacyNote(text: string, time: string): Annotation {
  return { text, time };
}

/**
 * Builds a study with a closed batch carrying two updates, an open batch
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
      principalInvestigator: {
        reference: 'Practitioner/p1',
        display: 'Dr. Ani'
      },
      note: [
        batchNote(
          'batch-1',
          '**Improved** sleep',
          '2026-02-01T10:00:00Z',
          'Practitioner/p1',
          'Dr. Ani'
        ),
        batchNote(
          'batch-1',
          'Second update',
          '2026-02-03T10:00:00Z',
          'Practitioner/p2',
          'Dr. Bima'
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

beforeEach(() => {
  vi.clearAllMocks();
  mockLocale.current = 'en';
  mockUseManageStudyCounts.mockImplementation(
    (
      _studyId: string | undefined,
      batches: readonly { id: string; start: string }[],
      today: string
    ) => {
      const map = new Map<string, { responses: number; completions: number }>();
      for (const batch of batches) {
        if (batch.start > today) continue;
        const counts = COUNTS[batch.id];
        if (counts) map.set(batch.id, counts);
      }
      return {
        participants: 42,
        responses: 10,
        batches: map,
        isPending: false
      };
    }
  );
  mockUsePractitionerPhotos.mockReturnValue({
    data: { 'Practitioner/p1': 'https://cdn.example.com/ani.jpg' }
  });
  mockTitleMap.clear();
  mockTitleMap.set('phq2', { title: 'PHQ-2', durationMinutes: null });
  mockMutate.mockImplementation(
    (_input: unknown, options?: { onSuccess?: () => void }) => {
      options?.onSuccess?.();
    }
  );
});

describe('BatchTimeline', () => {
  it('renders the summary strip, one row per batch in batch order and the legacy general findings list', () => {
    const study = makeStudy();
    render(<BatchTimeline study={study} today={TODAY} />);

    expect(mockUseManageStudyCounts).toHaveBeenCalledTimes(1);
    expect(mockUseManageStudyCounts).toHaveBeenCalledWith(
      'study-1',
      study.batches,
      TODAY
    );
    expect(mockUsePractitionerPhotos).toHaveBeenCalledWith([
      'Practitioner/p1',
      'Practitioner/p2'
    ]);

    const summary = screen.getByTestId('timeline-summary');
    expect(summary).toHaveTextContent('42 of 100 participants');
    expect(screen.getByTestId('timeline-tile-batches-value')).toHaveTextContent(
      '1 / 3'
    );
    expect(
      screen.getByTestId('timeline-tile-findings-value')
    ).toHaveTextContent('1 / 3');
    expect(
      screen.getByTestId('timeline-tile-responses-value')
    ).toHaveTextContent('10');

    const rows = screen.getAllByTestId('batch-row');
    expect(rows.map(row => row.getAttribute('data-batch-id'))).toEqual([
      'batch-1',
      'batch-2',
      'batch-3'
    ]);
    expect(rows[0]).toHaveAttribute('data-state', 'closed');
    expect(rows[0]).toHaveTextContent('Batch 1');
    expect(rows[0]).toHaveTextContent(
      expectedPeriod('en-GB', new Date(2026, 0, 1), new Date(2026, 0, 31)),
      { normalizeWhitespace: false }
    );
    expect(within(rows[0]).getByTestId('batch-counts')).toHaveTextContent(
      '7 responses · 5 finished'
    );
    expect(rows[1]).toHaveAttribute('data-state', 'open');
    expect(within(rows[1]).getByTestId('batch-counts')).toHaveTextContent(
      '3 responses · 2 finished'
    );
    expect(rows[2]).toHaveAttribute('data-state', 'upcoming');
    expect(within(rows[2]).queryByTestId('batch-counts-error')).toBeNull();

    expect(within(rows[0]).queryByTestId('batch-thread')).toBeNull();
    expect(within(rows[0]).getByTestId('batch-preview')).toHaveTextContent(
      'Second update'
    );

    fireEvent.click(within(rows[0]).getByTestId('batch-disclosure'));
    const thread = within(rows[0]).getByTestId('batch-thread');
    const bodies = within(thread).getAllByTestId('finding-post-body');
    expect(bodies.map(body => body.textContent)).toEqual([
      'Improved sleep',
      'Second update'
    ]);

    const general = screen.getByTestId('timeline-general');
    expect(within(general).getByText('General')).toBeInTheDocument();
    expect(general).toHaveTextContent('General note');
    expect(general).toHaveTextContent(
      `Posted ${formatBatchDate('2026-01-15', 'en')}`
    );
  });

  it('renders the section heading with the section title token and the legacy heading with the small card title token', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const heading = screen.getByRole('heading', { level: 2 });
    expect(heading).toHaveClass('text-section-title');
    expect(heading).not.toHaveClass('text-base', 'font-bold');

    const legacyHeading = within(
      screen.getByTestId('timeline-general')
    ).getByRole('heading', { level: 3 });
    expect(legacyHeading).toHaveClass('text-card-title-sm');
    expect(legacyHeading).not.toHaveClass('text-sm', 'font-bold');
  });

  it('formats the batch period for the active locale', () => {
    mockLocale.current = 'id';
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    expect(screen.getAllByTestId('batch-row')[0]).toHaveTextContent(
      expectedPeriod('id-ID', new Date(2026, 0, 1), new Date(2026, 0, 31)),
      { normalizeWhitespace: false }
    );
  });

  it('opens the actionable batch by default and keeps at most one batch expanded when another is selected', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const rows = screen.getAllByTestId('batch-row');
    const disclosure = (row: HTMLElement) =>
      within(row).getByTestId('batch-disclosure');

    expect(disclosure(rows[0])).toHaveAttribute('aria-expanded', 'false');
    expect(disclosure(rows[1])).toHaveAttribute('aria-expanded', 'true');
    expect(disclosure(rows[2])).toHaveAttribute('aria-expanded', 'false');
    expect(within(rows[1]).getByTestId('composer-prompt')).toBeInTheDocument();

    fireEvent.click(disclosure(rows[0]));

    expect(disclosure(rows[0])).toHaveAttribute('aria-expanded', 'true');
    expect(disclosure(rows[1])).toHaveAttribute('aria-expanded', 'false');
    expect(within(rows[0]).getByTestId('batch-thread')).toBeInTheDocument();
    expect(within(rows[1]).queryByTestId('composer-prompt')).toBeNull();
  });

  it('renders the index rail beside the feed in a two-column grid from lg and expands a batch from its entries', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const timeline = screen.getByTestId('batch-timeline');
    const grid = timeline.querySelector(
      '.lg\\:grid-cols-\\[minmax\\(0\\,1fr\\)_20rem\\]'
    );
    expect(grid).not.toBeNull();

    const rail = screen.getByTestId('batch-index-rail');
    expect(rail.className).toContain('lg:sticky');

    const entries = within(rail).getAllByTestId('batch-index-entry');
    expect(entries.map(entry => entry.getAttribute('data-batch-id'))).toEqual([
      'batch-1',
      'batch-2',
      'batch-3'
    ]);
    expect(entries[0]).toHaveTextContent('Closed');
    expect(entries[1]).toHaveTextContent('Open');
    expect(entries[2]).toHaveTextContent('Upcoming');
    expect(entries[1]).toHaveAttribute('data-active', 'true');

    fireEvent.click(entries[0]);

    const rows = screen.getAllByTestId('batch-row');
    expect(within(rows[0]).getByTestId('batch-disclosure')).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    expect(entries[0]).toHaveAttribute('data-active', 'true');
    expect(entries[1]).toHaveAttribute('data-active', 'false');
  });

  it('opens one composer at a time and closes it when the expanded batch changes', () => {
    render(<BatchTimeline study={makeStudy()} today={TODAY} />);

    const rows = screen.getAllByTestId('batch-row');
    expect(screen.queryAllByRole('textbox')).toHaveLength(0);

    fireEvent.click(
      within(rows[1]).getByRole('button', {
        name: /Post an update for this batch/
      })
    );
    expect(within(rows[1]).getByRole('textbox')).toBeInTheDocument();

    fireEvent.click(within(rows[0]).getByTestId('batch-disclosure'));

    expect(within(rows[1]).queryByTestId('composer-prompt')).toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('appends a new finding carrying the row completion count and shows it in the batch thread after success', () => {
    const initial = makeStudy();
    const { rerender } = render(
      <BatchTimeline study={initial} today={TODAY} />
    );

    const row = screen.getAllByTestId('batch-row')[0];
    fireEvent.click(within(row).getByTestId('batch-disclosure'));
    fireEvent.click(
      within(row).getByRole('button', {
        name: /Post an update for this batch/
      })
    );
    fireEvent.change(within(row).getByRole('textbox'), {
      target: { value: 'Sleep stayed stable' }
    });
    fireEvent.click(within(row).getByRole('button', { name: 'Post' }));

    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        studyId: 'study-1',
        batchId: 'batch-1',
        text: 'Sleep stayed stable',
        participantCount: 5,
        mode: 'append'
      }),
      expect.anything()
    );

    const updatedStudy = appendFinding(initial.study, {
      text: 'Sleep stayed stable',
      time: '2026-02-04T10:00:00Z',
      authorReference: 'Practitioner/p1',
      authorDisplay: 'Dr. Ani',
      participantCount: 5,
      batchId: 'batch-1'
    });
    rerender(
      <BatchTimeline
        study={{ ...initial, study: updatedStudy }}
        today={TODAY}
      />
    );

    const thread = within(screen.getAllByTestId('batch-row')[0]).getByTestId(
      'batch-thread'
    );
    expect(within(thread).getByText('Sleep stayed stable')).toBeInTheDocument();
  });
});
