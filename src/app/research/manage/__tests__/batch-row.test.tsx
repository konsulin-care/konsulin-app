import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import type { StudyFinding } from '@/utils/fhir/study-findings';
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import BatchRow from '../batch-row';

const { mockComposerProps, mockTitleMap, mockLocale } = vi.hoisted(() => ({
  mockComposerProps: { current: undefined as unknown },
  mockTitleMap: new Map<string, { title: string; durationMinutes: null }>(),
  mockLocale: { current: 'en' as 'en' | 'id' }
}));

vi.mock('@/i18n', async () => {
  const { createUseTranslationsMock } =
    await import('@/i18n/__tests__/test-messages');
  return { useTranslations: createUseTranslationsMock() };
});

vi.mock('@/lib/locale', () => ({ useLocale: () => mockLocale.current }));

vi.mock('@/services/api/questionnaire-info', () => ({
  useQuestionnaireTitles: () => ({ data: mockTitleMap })
}));

vi.mock('next/image', async () => {
  const { createNextImageMock } = await import('@/__tests__/mocks/next-image');
  return createNextImageMock();
});

vi.mock('../batch-finding-composer', () => ({
  default: (props: unknown) => {
    mockComposerProps.current = props;
    return <div data-testid='composer-stub' />;
  }
}));

const TODAY = '2026-02-10';

const BATCH: ResearchBatch = {
  id: 'batch-2',
  start: '2026-02-01',
  end: '2026-02-28',
  questionnaireIds: ['phq2', 'gad7', 'ocean']
};

/**
 * Builds a study fixture with one batch and a principal investigator.
 *
 * @returns The study fixture.
 */
function makeStudy(): ResearchStudyWithBatches {
  return {
    study: {
      resourceType: 'ResearchStudy',
      id: 'study-1',
      status: 'active',
      title: 'Sleep and Mood',
      principalInvestigator: {
        reference: 'Practitioner/p1',
        display: 'Dr. Ani'
      }
    },
    batches: [BATCH],
    currentBatch: BATCH,
    daysRemaining: 18
  };
}

/** Builds one batch finding. */
function post(text: string, time: string, edited = false): StudyFinding {
  return { id: text, text, time, authorName: 'Dr. Ani', edited };
}

/**
 * Renders the row with the shared fixtures and any prop overrides.
 *
 * @param overrides - Props to override on the row.
 * @returns The render result.
 */
function renderRow(overrides: Partial<Parameters<typeof BatchRow>[0]> = {}) {
  return render(
    <BatchRow
      study={makeStudy()}
      batch={BATCH}
      index={1}
      today={TODAY}
      posts={[]}
      counts={{ responses: 7, completions: 5 }}
      authorPhotos={{ 'Dr. Ani': 'https://cdn.example.com/ani.jpg' }}
      composerOpen={false}
      onComposerOpenChange={vi.fn()}
      {...overrides}
    />
  );
}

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

beforeEach(() => {
  vi.clearAllMocks();
  mockLocale.current = 'en';
  mockTitleMap.clear();
  mockTitleMap.set('phq2', { title: 'PHQ-2', durationMinutes: null });
  mockTitleMap.set('gad7', { title: 'GAD-7', durationMinutes: null });
  mockTitleMap.set('ocean', { title: 'Big Five', durationMinutes: null });
});

describe('BatchRow', () => {
  it('renders the batch number, its period, a state badge and a responses and finished meta line', () => {
    renderRow();

    const row = screen.getByTestId('batch-row');
    expect(row).toHaveAttribute('data-batch-id', 'batch-2');
    expect(row).toHaveAttribute('data-state', 'open');
    expect(screen.getByTestId('batch-number')).toHaveTextContent('Batch 2');
    expect(screen.getByTestId('batch-period')).toHaveTextContent(
      expectedPeriod('en-GB', new Date(2026, 1, 1), new Date(2026, 1, 28)),
      { normalizeWhitespace: false }
    );
    expect(screen.getByTestId('batch-state-badge')).toHaveTextContent('Open');
    expect(screen.getByTestId('batch-counts')).toHaveTextContent(
      '7 responses · 5 finished'
    );
    expect(screen.queryByTestId('batch-counts-error')).toBeNull();
    expect(screen.getByTestId('batch-days-left')).toHaveTextContent(
      '18 days left'
    );
  });

  it('renders the responses and finished counts passed as a prop', () => {
    renderRow({ counts: { responses: 9, completions: 4 } });

    expect(screen.getByTestId('batch-counts')).toHaveTextContent(
      '9 responses · 4 finished'
    );
    expect(mockComposerProps.current).toMatchObject({ completions: 4 });
  });

  it('renders an alert with the common error title instead of zero counts when counts is null', () => {
    renderRow({ counts: null });

    expect(screen.getByTestId('batch-counts-error')).toHaveTextContent(
      'Something went wrong'
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    expect(screen.queryByTestId('batch-counts')).toBeNull();
  });

  it('renders two questionnaire title chips and collapses the rest into a +N chip listing every title', () => {
    renderRow();

    const chips = screen.getAllByTestId('batch-questionnaire-chip');
    expect(chips).toHaveLength(2);
    expect(chips[0]).toHaveTextContent('PHQ-2');
    expect(chips[1]).toHaveTextContent('GAD-7');

    const more = screen.getByTestId('batch-questionnaire-more');
    expect(more).toHaveTextContent('+1 more');
    expect(more).toHaveAttribute('title', 'PHQ-2 · GAD-7 · Big Five');
  });

  it('renders the batch posts through the shared post component in chronological order and passes its own completion count to the composer', () => {
    renderRow({
      posts: [
        post('Second update', '2026-02-03T10:00:00Z'),
        post('First update', '2026-02-01T10:00:00Z')
      ],
      composerOpen: true
    });

    const thread = screen.getByTestId('batch-thread');
    const bodies = within(thread).getAllByTestId('finding-post-body');
    expect(bodies.map(body => body.textContent)).toEqual([
      'First update',
      'Second update'
    ]);
    expect(screen.getAllByTestId('batch-post')).toHaveLength(2);

    expect(mockComposerProps.current).toMatchObject({
      open: true,
      completions: 5,
      batch: BATCH
    });
  });
});
