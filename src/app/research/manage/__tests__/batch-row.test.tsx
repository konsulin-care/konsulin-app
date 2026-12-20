import type { ResearchStudyWithBatches } from '@/services/api/researcher';
import type { ResearchBatch } from '@/utils/fhir/research';
import type { StudyFinding } from '@/utils/fhir/study-findings';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
const NOW = new Date('2026-02-10T12:00:00Z');

const BATCH: ResearchBatch = {
  id: 'batch-2',
  start: '2026-02-01',
  end: '2026-02-28',
  questionnaireIds: ['phq2', 'gad7', 'ocean']
};

const CLOSED_BATCH: ResearchBatch = {
  id: 'batch-1',
  start: '2026-01-01',
  end: '2026-01-31',
  questionnaireIds: ['phq2']
};

/**
 * Builds a study fixture with one batch and a principal investigator.
 *
 * @param batch - Batch the study fixture carries.
 * @returns The study fixture.
 */
function makeStudy(batch: ResearchBatch = BATCH): ResearchStudyWithBatches {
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
    batches: [batch],
    currentBatch: batch,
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
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  mockLocale.current = 'en';
  mockTitleMap.clear();
  mockTitleMap.set('phq2', { title: 'PHQ-2', durationMinutes: null });
  mockTitleMap.set('gad7', { title: 'GAD-7', durationMinutes: null });
  mockTitleMap.set('ocean', { title: 'Big Five', durationMinutes: null });
});

afterEach(() => {
  vi.useRealTimers();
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
    const stateBadge = screen.getByTestId('batch-state-badge');
    expect(stateBadge).toHaveTextContent('Open');
    expect(stateBadge).toHaveClass('w-fit', 'bg-muted', 'text-charcoal-700');
    expect(screen.getByTestId('batch-counts')).toHaveTextContent(
      '7 responses · 5 finished'
    );
    expect(screen.queryByTestId('batch-counts-error')).toBeNull();
    expect(screen.getByTestId('batch-days-left')).toHaveTextContent(
      '18 days left'
    );
  });

  it('renders the batch identity as plain row content outside the disclosure control', () => {
    renderRow();

    const disclosure = screen.getByTestId('batch-disclosure');
    expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    expect(disclosure).not.toContainElement(screen.getByTestId('batch-number'));
    expect(disclosure).not.toContainElement(screen.getByTestId('batch-period'));
    expect(disclosure).not.toContainElement(
      screen.getByTestId('batch-state-badge')
    );
  });

  it('renders the disclosure control after the row content with the chevron centered inside it', () => {
    renderRow({
      batch: CLOSED_BATCH,
      study: makeStudy(CLOSED_BATCH),
      index: 0,
      expanded: false,
      posts: [post('Latest update body', '2026-02-08T12:00:00Z')]
    });

    const disclosure = screen.getByTestId('batch-disclosure');
    const preview = screen.getByTestId('batch-preview');
    const position = preview.compareDocumentPosition(disclosure);
    expect(position & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(disclosure).toContainElement(
      screen.getByTestId('batch-disclosure-chevron')
    );
    expect(disclosure.className).toContain('justify-center');
  });

  it('rotates the chevron while expanded and points aria-controls at the thread id', () => {
    renderRow({ posts: [post('One update', '2026-02-08T12:00:00Z')] });

    const disclosure = screen.getByTestId('batch-disclosure');
    expect(disclosure).toHaveAttribute('aria-controls', 'batch-thread-batch-2');
    expect(screen.getByTestId('batch-thread')).toHaveAttribute(
      'id',
      'batch-thread-batch-2'
    );
    expect(screen.getByTestId('batch-disclosure-chevron')).toHaveClass(
      'rotate-180'
    );
  });

  it('hides the thread when collapsed and exposes the disclosure control that toggles it', () => {
    const onToggle = vi.fn();
    renderRow({ expanded: false, onToggle });

    expect(screen.queryByTestId('batch-thread')).toBeNull();
    const disclosure = screen.getByTestId('batch-disclosure');
    expect(disclosure).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(disclosure);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('toggles the batch from any non-interactive area of a collapsed row', () => {
    const onToggle = vi.fn();
    renderRow({
      batch: CLOSED_BATCH,
      study: makeStudy(CLOSED_BATCH),
      index: 0,
      expanded: false,
      onToggle,
      posts: [post('Latest update body', '2026-02-08T12:00:00Z')]
    });

    fireEvent.click(screen.getByTestId('batch-number'));
    expect(onToggle).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByTestId('batch-preview'));
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it('opens the questionnaire list without toggling the batch when the chip is clicked on a collapsed row', () => {
    const onToggle = vi.fn();
    renderRow({ expanded: false, onToggle });

    fireEvent.click(screen.getByTestId('batch-questionnaire-count'));

    expect(screen.getByTestId('batch-questionnaire-count')).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    expect(screen.getByTestId('batch-questionnaire-list')).toBeInTheDocument();
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('leaves the expanded thread and composer body inert while the disclosure control toggles', () => {
    const onToggle = vi.fn();
    renderRow({
      expanded: true,
      onToggle,
      posts: [post('One update', '2026-02-08T12:00:00Z')]
    });

    fireEvent.click(screen.getByTestId('finding-post-body'));
    fireEvent.click(screen.getByTestId('composer-stub'));
    expect(onToggle).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('batch-disclosure'));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it('renders a clamped latest-update preview line for a collapsed closed batch with findings', () => {
    renderRow({
      batch: CLOSED_BATCH,
      study: makeStudy(CLOSED_BATCH),
      index: 0,
      expanded: false,
      posts: [
        post('Older update', '2026-01-30T12:00:00Z'),
        post('Latest update body', '2026-02-08T12:00:00Z')
      ]
    });

    const preview = screen.getByTestId('batch-preview');
    expect(preview).toHaveTextContent('Latest update body');
    expect(preview).toHaveTextContent('updated 2d ago');
    expect(preview.className).toContain('line-clamp-2');
    expect(preview.className).toContain('batch-preview-mist');
    expect(screen.queryByTestId('batch-thread')).toBeNull();
  });

  it('keeps the mist class off the header, meta and questionnaire control of a collapsed row', () => {
    renderRow({
      batch: CLOSED_BATCH,
      study: makeStudy(CLOSED_BATCH),
      index: 0,
      expanded: false,
      posts: [post('Latest update body', '2026-02-08T12:00:00Z')]
    });

    for (const id of [
      'batch-number',
      'batch-period',
      'batch-meta',
      'batch-questionnaire-count'
    ]) {
      expect(screen.getByTestId(id).className).not.toContain(
        'batch-preview-mist'
      );
    }
  });

  it('applies no mist class on a collapsed row without a preview', () => {
    const { container } = renderRow({
      expanded: false,
      posts: [post('Hidden update', '2026-02-08T12:00:00Z')]
    });

    expect(screen.queryByTestId('batch-preview')).toBeNull();
    expect(container.querySelector('.batch-preview-mist')).toBeNull();
  });

  it('renders no preview line for a collapsed upcoming batch', () => {
    const upcoming: ResearchBatch = {
      id: 'batch-3',
      start: '2026-03-01',
      end: '2026-03-31',
      questionnaireIds: ['phq2']
    };
    renderRow({
      batch: upcoming,
      study: makeStudy(upcoming),
      expanded: false,
      posts: [post('Should not preview', '2026-02-08T12:00:00Z')]
    });

    expect(screen.queryByTestId('batch-preview')).toBeNull();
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

  it('collapses questionnaire titles into one count control that lists every title when opened', () => {
    renderRow();

    expect(screen.queryByTestId('batch-questionnaire-chip')).toBeNull();
    const control = screen.getByTestId('batch-questionnaire-count');
    expect(control).toHaveTextContent('3 questionnaires');
    expect(control).toHaveClass('w-fit', 'bg-muted', 'text-charcoal-700');
    expect(control).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('batch-questionnaire-list')).toBeNull();

    fireEvent.click(control);

    expect(control).toHaveAttribute('aria-expanded', 'true');
    const list = screen.getByTestId('batch-questionnaire-list');
    expect(
      within(list)
        .getAllByRole('listitem')
        .map(item => item.textContent)
    ).toEqual(['PHQ-2', 'GAD-7', 'Big Five']);
  });

  it('renders the batch posts in chronological order with a connector between them and a relative timestamp in each head', () => {
    renderRow({
      posts: [
        post('Second update', '2026-02-09T12:00:00Z'),
        post('First update', '2026-02-08T12:00:00Z')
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

    const connectors = within(thread).getAllByTestId('finding-post-connector');
    expect(connectors).toHaveLength(1);

    const heads = within(thread).getAllByTestId('finding-post-head');
    expect(heads[0]).toHaveTextContent('Dr. Ani');
    expect(heads[0]).toHaveTextContent('2d ago');
    expect(heads[1]).toHaveTextContent('1d ago');

    expect(mockComposerProps.current).toMatchObject({
      open: true,
      completions: 5,
      batch: BATCH
    });
  });

  it('marks an edited post with its relative edit time in the post head', () => {
    renderRow({
      posts: [
        post('Edited update', '2026-02-09T12:00:00Z', true),
        post('Plain update', '2026-02-08T12:00:00Z')
      ]
    });

    const heads = screen.getAllByTestId('finding-post-head');
    expect(heads[0]).toHaveTextContent('2d ago');
    expect(heads[1]).toHaveTextContent('edited 1d ago');
  });
});
